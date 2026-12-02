import { z } from "zod";

import { customerCrmDataCopy } from "@/domain/copy/customer-crm";
import {
  CUSTOMER_TAG_COLORS,
  CUSTOMER_TAG_SLUG_PATTERN,
  isReservedTagSlug,
  MAX_CUSTOMER_TAGS,
  NOTE_MAX,
  TAG_NAME_MAX,
  TAG_NAME_UZ_MIN,
} from "@/domain/customer-crm";
import { localized, type LocalizedOf } from "@/lib/i18n/localized";

/**
 * Validation of the customer CRM forms (backend B5), shared by the dialogs and the Server Actions:
 * one schema per admin language. A tag's slug is immutable after creation; its name mirrors the
 * API (`uz` 2..40 required, `ru` / `en` ≤ 40 optional); a note is 1..2000 trimmed characters.
 */
export const customerCrmSchemas = localized(customerCrmDataCopy, (m) => {
  const optionalName = z.string().trim().max(TAG_NAME_MAX, m.maxChars(TAG_NAME_MAX));
  const slug = z
    .string()
    .trim()
    .regex(CUSTOMER_TAG_SLUG_PATTERN, m.slugInvalid)
    .refine((value) => !isReservedTagSlug(value), { error: m.slugReserved });
  const form = z.object({
    slug,
    name: z.object({
      uz: z
        .string()
        .trim()
        .min(TAG_NAME_UZ_MIN, m.tagNameUzRequired)
        .max(TAG_NAME_MAX, m.maxChars(TAG_NAME_MAX)),
      ru: optionalName,
      en: optionalName,
    }),
    color: z.enum(CUSTOMER_TAG_COLORS, { error: m.colorInvalid }),
  });
  return {
    tagId: z.number().int().positive(),
    tagSlug: slug,
    tagForm: form,
    tagEdit: form.omit({ slug: true }),
    tagIds: z
      .array(z.number().int().positive())
      .max(MAX_CUSTOMER_TAGS, m.tooManyTags(MAX_CUSTOMER_TAGS)),
    note: z.string().trim().min(1, m.noteRequired).max(NOTE_MAX, m.noteTooLong(NOTE_MAX)),
    noteId: z.number().int().positive(),
    customerId: z.string().regex(/^\d{1,18}$/),
  };
});

export type CustomerTagFormValues = z.infer<LocalizedOf<typeof customerCrmSchemas>["tagForm"]>;
export type CustomerTagEditValues = z.infer<LocalizedOf<typeof customerCrmSchemas>["tagEdit"]>;

export const EMPTY_CUSTOMER_TAG: CustomerTagFormValues = {
  slug: "",
  name: { uz: "", ru: "", en: "" },
  color: "gold",
};
