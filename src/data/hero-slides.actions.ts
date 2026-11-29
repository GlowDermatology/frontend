"use server";

import { updateTag } from "next/cache";
import { z } from "zod";

import { HERO_BENEFIT_ICONS, HERO_LAYOUTS, HERO_TONES } from "@/domain/hero";
import {
  HERO_BADGE_MAX,
  HERO_BENEFIT_MAX,
  HERO_BENEFITS_MAX,
  HERO_HEADLINE_MAX,
  HERO_IMAGE_SHAPES,
  HERO_SLIDE_ACTIONS,
  HERO_SUBTITLE_MAX,
  type AdminHeroSlide,
  type HeroSlidePatch,
} from "@/domain/hero-admin";
import { getAdminLocale } from "@/lib/i18n/admin-locale";
import { serverEnv } from "@/lib/env.server";

import {
  apiMutation,
  fieldErrorsFrom,
  guardAction,
  idempotencyKeySchemas,
  sessionToken,
} from "./action-guard";
import {
  apiCreateHeroSlide,
  apiDeleteHeroSlide,
  apiDeleteHeroSlidePicture,
  apiGetHeroSlide,
  apiHeroSlideAction,
  apiPatchHeroSlide,
  apiPutHeroSlidePicture,
  apiReorderHeroSlides,
} from "./api/hero-slides";
import { heroSlidePatchBody, mapHeroSlide, toActionResult } from "./api/mappers";
import type { ApiHeroSlide } from "./api/types";
import { dataCopy } from "./copy";
import * as mock from "./mock/hero-slides";
import { imageFileSchemas } from "./products.schema";
import { shopTags } from "./shop/tags";
import { dataSource } from "./source";
import type { ActionResult } from "./types";

/**
 * Hero slide mutations (contract §2.22). Every edit writes the slide's draft; `publish` makes the
 * draft what the website shows. The dates, the product and the order apply at once, so every
 * successful write revalidates the storefront's `shop:home` reads: the landing shows the change
 * immediately instead of after its cache lifetime. Each action answers with the slide as the server
 * has it now, which the editor merges without touching unsaved text.
 */

/** A slide id: digits in api mode, the demo's own counter otherwise. */
const idSchema = z.string().regex(/^\d{1,18}$/);
const cropSchema = z
  .tuple([z.number(), z.number(), z.number(), z.number()])
  .refine((crop) => crop.every((value) => Number.isFinite(value) && value >= -1 && value <= 2));

const texts = (max: number) =>
  z
    .object({
      uz: z.string().trim().max(max),
      ru: z.string().trim().max(max),
      en: z.string().trim().max(max),
    })
    .partial();

const instant = z.union([z.iso.datetime({ offset: true }), z.null()]);

const patchSchema = z
  .object({
    layout: z.enum(HERO_LAYOUTS),
    tone: z.enum(HERO_TONES),
    overlay: z.number().int().min(0).max(100),
    headline: texts(HERO_HEADLINE_MAX),
    subtitle: texts(HERO_SUBTITLE_MAX),
    badge: texts(HERO_BADGE_MAX),
    benefits: z
      .array(
        z.object({
          icon: z.enum(HERO_BENEFIT_ICONS),
          text: z.object({
            uz: z.string().trim().max(HERO_BENEFIT_MAX),
            ru: z.string().trim().max(HERO_BENEFIT_MAX),
            en: z.string().trim().max(HERO_BENEFIT_MAX),
          }),
        }),
      )
      .max(HERO_BENEFITS_MAX),
    productId: idSchema,
    startsAt: instant,
    endsAt: instant,
  })
  .partial()
  .strict();

type Result = ActionResult<AdminHeroSlide>;

/** The API's answer as the action's result; a slide this build cannot read is an unexpected error. */
function slideResult(data: ApiHeroSlide, unexpected: string): Result {
  const slide = mapHeroSlide(data, serverEnv.mediaHosts());
  return slide
    ? { ok: true, data: slide }
    : { ok: false, error: unexpected, code: "unexpected_error" };
}

async function prologue<T extends z.ZodType>(csrf: string, schema: T, input: unknown) {
  const guard = await guardAction(csrf);
  if (!guard.ok) return { failure: guard } as const;
  const locale = await getAdminLocale();
  const m = dataCopy[locale];
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { failure: fieldErrorsFrom(parsed.error, m.invalidForm) } as const;
  return {
    failure: null,
    session: guard.session,
    locale,
    m,
    data: parsed.data as z.infer<T>,
    api: (await dataSource()) === "api",
  } as const;
}

async function keySchema() {
  return idempotencyKeySchemas[await getAdminLocale()];
}

/** `POST hero-slides/`: a draft for a product, last in the order. */
export async function createHeroSlide(
  input: { productId: string; layout: string; tone: string },
  idempotencyKey: string,
  csrf: string,
): Promise<Result> {
  const schema = z.object({
    productId: idSchema,
    layout: z.enum(HERO_LAYOUTS),
    tone: z.enum(HERO_TONES),
    idempotencyKey: await keySchema(),
  });
  const ready = await prologue(csrf, schema, { ...input, idempotencyKey });
  if (ready.failure) return ready.failure;
  const { data: body, m } = ready;
  if (!ready.api) return mock.createHeroSlide(body.productId, body.layout, body.tone);
  return apiMutation("createHeroSlide", async () => {
    try {
      const { data } = await apiCreateHeroSlide(
        sessionToken(ready.session),
        { product_id: Number(body.productId), layout: body.layout, tone: body.tone },
        body.idempotencyKey,
      );
      updateTag(shopTags.home);
      return slideResult(data, m.unexpected);
    } catch (error) {
      return toActionResult(error);
    }
  });
}

/**
 * `PATCH hero-slides/{id}/` with what the editor changed (`heroSlideChanges`); nothing changed
 * answers the slide as it is, without a write.
 */
export async function updateHeroSlide(
  id: string,
  patch: HeroSlidePatch,
  idempotencyKey: string,
  csrf: string,
): Promise<Result> {
  const schema = z.object({ id: idSchema, patch: patchSchema, idempotencyKey: await keySchema() });
  const ready = await prologue(csrf, schema, { id, patch, idempotencyKey });
  if (ready.failure) {
    // Zod's paths start with `patch.`: the form's fields do not.
    const fieldErrors = Object.fromEntries(
      Object.entries(ready.failure.fieldErrors ?? {}).map(([key, message]) => [
        key.replace(/^patch\./, ""),
        message,
      ]),
    );
    return { ...ready.failure, fieldErrors };
  }
  const { data: body, m } = ready;
  const changes = body.patch as HeroSlidePatch;
  if (!ready.api) return mock.updateHeroSlide(body.id, changes);
  return apiMutation("updateHeroSlide", async () => {
    const token = sessionToken(ready.session);
    try {
      const json = heroSlidePatchBody(changes);
      if (Object.keys(json).length === 0) {
        return slideResult((await apiGetHeroSlide(token, body.id)).data, m.unexpected);
      }
      const { data } = await apiPatchHeroSlide(token, body.id, json, body.idempotencyKey);
      updateTag(shopTags.home);
      return slideResult(data, m.unexpected);
    } catch (error) {
      return toActionResult(error);
    }
  });
}

/**
 * `PUT hero-slides/{id}/picture/`: `formData` carries `image` (the photo as picked), `shape` and an
 * optional `crop` (`[x, y, w, h]` shares, JSON); `width` / `height` (the photo's pixels) are read by
 * the demo source only.
 */
export async function setHeroSlidePicture(
  id: string,
  formData: FormData,
  idempotencyKey: string,
  csrf: string,
): Promise<Result> {
  const guard = await guardAction(csrf);
  if (!guard.ok) return guard;
  const locale = await getAdminLocale();
  const m = dataCopy[locale];
  let crop: unknown = null;
  const rawCrop = formData.get("crop");
  if (typeof rawCrop === "string" && rawCrop) {
    try {
      crop = JSON.parse(rawCrop);
    } catch {
      crop = "invalid";
    }
  }
  const picked = formData.get("image");
  const parsed = z
    .object({
      id: idSchema,
      shape: z.enum(HERO_IMAGE_SHAPES),
      image: imageFileSchemas[locale],
      crop: cropSchema.nullable(),
      idempotencyKey: idempotencyKeySchemas[locale],
    })
    .safeParse({
      id,
      shape: formData.get("shape"),
      image: picked instanceof File && picked.size > 0 ? picked : undefined,
      crop,
      idempotencyKey,
    });
  if (!parsed.success) return fieldErrorsFrom(parsed.error, m.invalidForm);
  const body = parsed.data;
  if ((await dataSource()) !== "api") {
    const width = Number(formData.get("width"));
    const height = Number(formData.get("height"));
    return mock.setHeroSlidePicture(
      body.id,
      body.shape,
      body.image,
      body.crop,
      width > 0 && height > 0 ? { width, height } : null,
    );
  }
  return apiMutation("setHeroSlidePicture", async () => {
    try {
      const upload = new FormData();
      upload.set("image", body.image, body.image.name);
      upload.set("shape", body.shape);
      if (body.crop) upload.set("crop", JSON.stringify(body.crop));
      const { data } = await apiPutHeroSlidePicture(
        sessionToken(guard.session),
        body.id,
        upload,
        body.idempotencyKey,
      );
      updateTag(shopTags.home);
      return slideResult(data, m.unexpected);
    } catch (error) {
      return toActionResult(error);
    }
  });
}

/** `DELETE hero-slides/{id}/picture/?shape=`: the draft loses that picture. */
export async function removeHeroSlidePicture(
  id: string,
  shape: string,
  idempotencyKey: string,
  csrf: string,
): Promise<Result> {
  const schema = z.object({
    id: idSchema,
    shape: z.enum(HERO_IMAGE_SHAPES),
    idempotencyKey: await keySchema(),
  });
  const ready = await prologue(csrf, schema, { id, shape, idempotencyKey });
  if (ready.failure) return ready.failure;
  const { data: body, m } = ready;
  if (!ready.api) return mock.removeHeroSlidePicture(body.id, body.shape);
  return apiMutation("removeHeroSlidePicture", async () => {
    try {
      const { data } = await apiDeleteHeroSlidePicture(
        sessionToken(ready.session),
        body.id,
        body.shape,
        body.idempotencyKey,
      );
      updateTag(shopTags.home);
      return slideResult(data, m.unexpected);
    } catch (error) {
      return toActionResult(error);
    }
  });
}

/**
 * `POST hero-slides/{id}/{action}/`: `publish` (the draft becomes the live copy; refused on `image` /
 * `headline.uz`), `unpublish`, `discard` (the draft is the live copy again), `archive`, `restore`.
 */
export async function transitionHeroSlide(
  id: string,
  action: string,
  idempotencyKey: string,
  csrf: string,
): Promise<Result> {
  const schema = z.object({
    id: idSchema,
    action: z.enum(HERO_SLIDE_ACTIONS),
    idempotencyKey: await keySchema(),
  });
  const ready = await prologue(csrf, schema, { id, action, idempotencyKey });
  if (ready.failure) return ready.failure;
  const { data: body, m } = ready;
  if (!ready.api) return mock.transitionHeroSlide(body.id, body.action);
  return apiMutation("transitionHeroSlide", async () => {
    try {
      const { data } = await apiHeroSlideAction(
        sessionToken(ready.session),
        body.id,
        body.action,
        body.idempotencyKey,
      );
      updateTag(shopTags.home);
      return slideResult(data, m.unexpected);
    } catch (error) {
      return toActionResult(error);
    }
  });
}

/** `DELETE hero-slides/{id}/`: a draft or archived slide and its pictures. */
export async function deleteHeroSlide(
  id: string,
  idempotencyKey: string,
  csrf: string,
): Promise<ActionResult<{ id: string }>> {
  const schema = z.object({ id: idSchema, idempotencyKey: await keySchema() });
  const ready = await prologue(csrf, schema, { id, idempotencyKey });
  if (ready.failure) return ready.failure;
  const { data: body } = ready;
  if (!ready.api) return mock.deleteHeroSlide(body.id);
  return apiMutation("deleteHeroSlide", async () => {
    try {
      await apiDeleteHeroSlide(sessionToken(ready.session), body.id, body.idempotencyKey);
      updateTag(shopTags.home);
      return { ok: true, data: { id: body.id } };
    } catch (error) {
      return toActionResult(error);
    }
  });
}

/** `PUT hero-slides/order/`: the complete new order of the working list. */
export async function reorderHeroSlides(
  ids: string[],
  idempotencyKey: string,
  csrf: string,
): Promise<ActionResult<AdminHeroSlide[]>> {
  const schema = z.object({
    ids: z
      .array(idSchema)
      .max(200)
      .refine((list) => new Set(list).size === list.length),
    idempotencyKey: await keySchema(),
  });
  const ready = await prologue(csrf, schema, { ids, idempotencyKey });
  if (ready.failure) return ready.failure;
  const { data: body } = ready;
  if (!ready.api) return mock.reorderHeroSlides(body.ids);
  return apiMutation("reorderHeroSlides", async () => {
    try {
      const { data } = await apiReorderHeroSlides(
        sessionToken(ready.session),
        body.ids.map(Number),
        body.idempotencyKey,
      );
      updateTag(shopTags.home);
      const hosts = serverEnv.mediaHosts();
      return {
        ok: true,
        data: data.results
          .map((slide) => mapHeroSlide(slide, hosts))
          .filter((slide) => slide !== null),
      };
    } catch (error) {
      return toActionResult(error);
    }
  });
}
