import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { StaffSession, VerifyStaffOptions } from "./auth";

/**
 * Specialists, their own services, schedules and the clinic (contract §2.17, gap
 * FND-1): mappers against a recorded specialist, the demo's refusals, and
 * the api branch's requests (only changed fields, `force`, keys, remaps).
 */

const verifyStaff = vi.fn<(options?: VerifyStaffOptions) => Promise<StaffSession>>();
const refresh = vi.fn();
const updateTag = vi.fn();
const apiFetch = vi.fn();
const cachedGet = vi.fn();

vi.mock("next/server", () => ({ connection: vi.fn(async () => undefined) }));
/** The admin language the requests carry (cookie `gd_admin_language`; unset = Uzbek). */
const adminLanguage = vi.hoisted(() => ({ value: undefined as string | undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "gd_admin_language" && adminLanguage.value
        ? { name, value: adminLanguage.value }
        : undefined,
  }),
  headers: async () => new Headers(),
}));
vi.mock("next/cache", () => ({
  refresh: () => refresh(),
  updateTag: (tag: string) => updateTag(tag),
}));
vi.mock("./auth", () => ({
  verifyStaff: (options?: VerifyStaffOptions) => verifyStaff(options),
  requireApiToken: async () => "t",
}));
vi.mock("./mock/delay", () => ({ delay: async () => undefined }));
vi.mock("./api/client", () => ({
  apiFetch: (...args: unknown[]) => apiFetch(...args),
  cachedGet: (...args: unknown[]) => cachedGet(...args),
  apiFetchRaw: vi.fn(),
  buildQuery: () => "",
}));

import specialistFixture from "./api/__fixtures__/specialist-2.json";
import { ApiError } from "./api/errors";
import {
  mapClinicSpecialist,
  specialistFormValues,
  specialistListParams,
  specialistPatchBody,
  workingWeekBody,
} from "./api/mappers/clinic";
import type { ApiClinicSpecialist, ErrorEnvelope } from "./api/types";
import {
  createBlock,
  createOverride,
  deleteScheduleEntry,
  deleteSpecialistService,
  saveClinic,
  saveSpecialistService,
  saveWorkingHours,
  setSpecialistServiceActive,
  updateSpecialist,
} from "./clinic.actions";
import {
  EMPTY_SPECIALIST_SERVICE,
  specialistFormSchema,
  workingWeekSchema,
  type SpecialistServiceFormValues,
} from "./clinic.schema";

const KEY = "6f1c2a0e-9b8d-4c37-8a1e-2f3b4c5d6e7f";
const CSRF = "csrf-token";
const respond = (status: number, data: unknown) => ({ status, data, headers: new Headers() });
const originalSource = process.env.GLOWDERMA_DATA_SOURCE;
const jasur = mapClinicSpecialist(specialistFixture as unknown as ApiClinicSpecialist);

beforeEach(() => {
  delete process.env.GLOWDERMA_DATA_SOURCE;
  verifyStaff.mockReset();
  verifyStaff.mockResolvedValue({ ok: true, mode: "mock" });
  refresh.mockClear();
  updateTag.mockClear();
  apiFetch.mockReset();
  cachedGet.mockReset();
});

afterEach(() => {
  adminLanguage.value = undefined;
  if (originalSource === undefined) delete process.env.GLOWDERMA_DATA_SOURCE;
  else process.env.GLOWDERMA_DATA_SOURCE = originalSource;
});

describe("clinic mappers", () => {
  it("maps the recorded specialist with its own services and week", () => {
    expect(jasur).toMatchObject({
      id: "2",
      name: "Jasur Aliyev",
      role: "dermatologist",
      slotStepMin: 30,
      isActive: true,
      account: {
        id: "12",
        displayName: "Jasur Aliyev",
        email: "jasur@glowderma.uz",
        role: "specialist",
        isActive: true,
      },
      publishBlockers: [],
      services: [
        {
          id: "3",
          specialistId: "2",
          name: { uz: "Dermatolog konsultatsiyasi", ru: "", en: "" },
          shortName: { uz: "Konsultatsiya", ru: "", en: "" },
          category: "dermatology",
          price: 120_000,
          durationMin: 30,
          position: 0,
          isActive: true,
        },
        { id: "4", price: 90_000, durationMin: 20, position: 1 },
      ],
    });
    expect(jasur.workingHours[0]).toEqual({
      weekday: 0,
      locationId: "1",
      start: "09:00",
      end: "18:00",
      breakStart: "13:00",
      breakEnd: "14:00",
    });
  });

  it("renames the list filters and sends only changed profile fields", () => {
    expect(
      specialistListParams({
        q: "jas",
        status: "inactive",
        role: "dermatologist",
        sort: "position",
        page: 2,
        pageSize: 50,
      }),
    ).toEqual({
      search: "jas",
      is_active: false,
      role: "dermatologist",
      ordering: undefined,
      page: 2,
      page_size: 50,
    });
    const base = specialistFormValues(jasur);
    expect(specialistPatchBody(base, base)).toEqual({});
    expect(
      specialistPatchBody(base, { ...base, locationId: "2", locationIds: ["1", "2"] }),
    ).toEqual({ location_id: 2, location_ids: [1, 2] });
    expect(
      specialistPatchBody(
        base,
        { ...base, qualifications: { ...base.qualifications, ru: "Врач" }, isActive: false },
        true,
      ),
    ).toEqual({ qualifications: { ru: "Врач" }, is_active: false, force: true });
    // `force` only travels with a deactivation.
    expect(specialistPatchBody(base, { ...base, name: "Jasur A." }, true)).toEqual({
      name: "Jasur A.",
    });
    // B-W1: the recorded slug is kept; a new one is sent, `""` never is.
    expect(base.slug).toBe("jasur-aliyev");
    expect(specialistPatchBody(base, { ...base, slug: "dr-jasur" })).toEqual({ slug: "dr-jasur" });
    expect(specialistPatchBody(base, { ...base, slug: "" })).toEqual({});
    expect(specialistFormSchema.safeParse({ ...base, slug: "123" }).success).toBe(false);
    expect(specialistFormSchema.safeParse({ ...base, slug: "" }).success).toBe(true);
  });

  it("tolerates a draft without a clinic or a discipline and assigns its first clinic", () => {
    const draft = mapClinicSpecialist({
      ...(specialistFixture as unknown as ApiClinicSpecialist),
      role: "",
      location_id: null,
      location_ids: [],
      is_active: false,
      working_hours: [],
      publish_blockers: ["discipline", "clinic", "availability", "photo", "future" as never],
    });
    expect(draft).toMatchObject({ role: "", locationId: null, locationIds: [], isActive: false });
    // An unknown blocker (a newer backend) is dropped.
    expect(draft.publishBlockers).toEqual(["discipline", "clinic", "availability", "photo"]);
    const base = specialistFormValues(draft);
    expect(base).toMatchObject({ role: "", locationId: "", locationIds: [] });
    expect(specialistFormSchema.safeParse(base).success).toBe(true);
    // The blank discipline is never sent back; the first clinic travels with its list.
    expect(specialistPatchBody(base, { ...base, name: "Dr. Jasur" })).toEqual({
      name: "Dr. Jasur",
    });
    expect(specialistPatchBody(base, { ...base, locationId: "3", locationIds: ["3"] })).toEqual({
      location_id: 3,
      location_ids: [3],
    });
    expect(
      specialistFormSchema.safeParse({ ...base, locationId: "3", locationIds: [] }).success,
    ).toBe(false);
  });

  it("validates the week (grid, order, break inside) and sends it by weekday", () => {
    const day = {
      weekday: 2,
      locationId: "1",
      start: "09:00",
      end: "18:00",
      breakStart: null,
      breakEnd: null,
    };
    expect(workingWeekSchema.safeParse({ days: [{ ...day, start: "09:03" }] }).success).toBe(false);
    const late = workingWeekSchema.safeParse({
      days: [{ ...day, breakStart: "17:30", breakEnd: "18:30" }],
    });
    expect(late.success || late.error.issues[0]?.message).toBe(
      "Tanaffus ish vaqti ichida bo‘lsin.",
    );
    expect(
      workingWeekBody({ days: [day, { ...day, weekday: 0 }] }).days.map((d) => d.weekday),
    ).toEqual([0, 2]);
  });
});

describe("clinic actions in mock mode", () => {
  it("refuses a deactivation with appointments ahead unless forced", async () => {
    const base = specialistFormValues(jasur);
    const refused = await updateSpecialist(
      "2",
      { ...base, isActive: false },
      base,
      false,
      KEY,
      CSRF,
    );
    expect(refused).toMatchObject({ ok: false, code: "conflict" });
    if (!refused.ok) expect(refused.error).toMatch(/^Mutaxassisda 10 ta kelgusi qabul bor/);
    expect(
      await updateSpecialist("2", { ...base, isActive: false }, base, true, KEY, CSRF),
    ).toMatchObject({
      ok: true,
      data: { isActive: false },
    });
  });

  it("answers in the admin language like the backend (Accept-Language)", async () => {
    const base = specialistFormValues(jasur);
    adminLanguage.value = "ru";
    const refused = await updateSpecialist(
      "2",
      { ...base, isActive: false },
      base,
      false,
      KEY,
      CSRF,
    );
    if (!refused.ok) {
      expect(refused.error).toMatch(/^У специалиста 10 предстоящих приёмов/);
    } else {
      expect.unreachable("the deactivation must be refused");
    }
    adminLanguage.value = "en";
    const override = {
      date: "2026-10-20",
      dayOff: true,
      locationId: "",
      start: "",
      end: "",
      note: "",
    };
    expect(await createOverride("2", override, KEY, CSRF)).toMatchObject({
      error: "Check the fields.",
      fieldErrors: { date: "A past date cannot be chosen." },
    });
    expect(
      await createOverride(
        "2",
        {
          ...override,
          dayOff: false,
          locationId: "1",
          date: "2026-10-30",
          start: "9",
          end: "10:00",
        },
        KEY,
        CSRF,
      ),
    ).toMatchObject({ ok: false, fieldErrors: { start: "Enter the time as HH:MM." } });
  });

  it("answers the schedule rules: past dates, a taken date, overlapping blocks", async () => {
    const override = {
      date: "2026-10-20",
      dayOff: true,
      locationId: "",
      start: "",
      end: "",
      note: "",
    };
    expect(await createOverride("2", override, KEY, CSRF)).toMatchObject({
      fieldErrors: { date: "O‘tgan sanani tanlab bo‘lmaydi." },
    });
    expect(await createOverride("2", { ...override, date: "2026-10-31" }, KEY, CSRF)).toMatchObject(
      {
        fieldErrors: { date: "Bu sana uchun alohida jadval allaqachon bor." },
      },
    );
    expect(
      await createOverride(
        "2",
        {
          ...override,
          date: "2026-11-02",
          dayOff: false,
          locationId: "1",
          start: "10:00",
          end: "14:00",
        },
        KEY,
        CSRF,
      ),
    ).toMatchObject({
      ok: true,
      data: { date: "2026-11-02", start: "10:00", end: "14:00", dayOff: false },
    });
    const block = {
      startDate: "2026-10-26",
      startTime: "16:15",
      endDate: "2026-10-26",
      endTime: "17:00",
      kind: "busy" as const,
      label: "",
    };
    expect(await createBlock("1", block, KEY, CSRF)).toMatchObject({
      fieldErrors: { startTime: "Bu vaqt boshqa band vaqt bilan kesishadi." },
    });
    expect(await createBlock("1", { ...block, startTime: "16:30" }, KEY, CSRF)).toMatchObject({
      ok: true,
      data: { start: "2026-10-26T16:30:00+05:00", end: "2026-10-26T17:00:00+05:00", label: null },
    });
  });

  it("adds, toggles and refuses to delete a booked service; the checklist follows", async () => {
    const values: SpecialistServiceFormValues = {
      ...EMPTY_SPECIALIST_SERVICE,
      name: { uz: "Lazer terapiya", ru: "", en: "" },
      price: 200_000,
      durationMin: 45,
    };
    const created = await saveSpecialistService("1", null, values, null, KEY, CSRF);
    expect(created).toMatchObject({ ok: true });
    if (!created.ok) return;
    expect(created.data.services.at(-1)).toMatchObject({
      specialistId: "1",
      shortName: { uz: "Lazer terapiya" },
      price: 200_000,
      durationMin: 45,
      position: 2,
    });
    // A name the specialist already has is refused on the field.
    expect(
      await saveSpecialistService(
        "1",
        null,
        { ...values, name: { uz: "Qayta ko‘rik", ru: "", en: "" } },
        null,
        KEY,
        CSRF,
      ),
    ).toMatchObject({ fieldErrors: { "name.uz": expect.any(String) } });
    // One active service stays, so the checklist keeps no "service" blocker.
    expect(await setSpecialistServiceActive("1", "1", false, KEY, CSRF)).toMatchObject({
      ok: true,
      data: { publishBlockers: [] },
    });
    // A seeded (booked) service cannot be deleted; a new one can.
    expect(await deleteSpecialistService("1", "1", KEY, CSRF)).toMatchObject({ code: "conflict" });
    expect(await deleteSpecialistService("1", "draft-" + KEY, KEY, CSRF)).toEqual({
      ok: true,
      data: { id: "draft-" + KEY },
    });
    expect(await deleteSpecialistService("1", "99", KEY, CSRF)).toMatchObject({
      code: "not_found",
    });
  });
});

describe("clinic actions in api mode", () => {
  beforeEach(() => {
    process.env.GLOWDERMA_DATA_SOURCE = "api";
    verifyStaff.mockResolvedValue({ ok: true, mode: "api", token: "t", sid: null });
  });

  it("creates a clinic with a map pin and patches only changed details", async () => {
    const values = {
      name: { uz: "Yunusobod klinikasi", ru: "", en: "" },
      address: { uz: "Amir Temur ko‘chasi, 10", ru: "", en: "" },
      directions: { uz: "Kirish hovlidan", ru: "", en: "" },
      phone: "",
      latitude: 41.36721,
      longitude: 69.28764,
      isActive: true,
    };
    const saved = {
      ...values,
      id: 2,
      is_active: true,
      updated_at: "2026-10-26T09:00:00+05:00",
      phone: null,
    };
    apiFetch.mockResolvedValue(respond(201, saved));
    expect(await saveClinic(null, values, null, KEY, CSRF)).toMatchObject({
      ok: true,
      data: {
        id: "2",
        directions: values.directions,
        latitude: values.latitude,
        longitude: values.longitude,
      },
    });
    expect(apiFetch).toHaveBeenLastCalledWith(
      "/api/v1/admin/clinics/",
      expect.objectContaining({
        method: "POST",
        body: expect.objectContaining({
          name: values.name,
          address: values.address,
          directions: values.directions,
          is_active: true,
          phone: null,
          latitude: values.latitude,
          longitude: values.longitude,
        }),
      }),
    );
    expect(updateTag).toHaveBeenCalledWith("shop:specialists");
    await saveClinic(
      "2",
      { ...values, directions: { ...values.directions, en: "Courtyard entrance" } },
      values,
      KEY,
      CSRF,
    );
    expect(apiFetch).toHaveBeenLastCalledWith(
      "/api/v1/admin/clinics/2/",
      expect.objectContaining({
        method: "PATCH",
        body: { directions: { en: "Courtyard entrance" } },
      }),
    );
    await saveClinic("2", { ...values, latitude: null, longitude: null }, values, KEY, CSRF);
    expect(apiFetch).toHaveBeenLastCalledWith(
      "/api/v1/admin/clinics/2/",
      expect.objectContaining({
        method: "PATCH",
        body: { latitude: null, longitude: null },
      }),
    );
  });

  it("DELETEs an override or a block with the Idempotency-Key and refuses a bad key", async () => {
    apiFetch.mockResolvedValue(respond(204, undefined));
    expect(await deleteScheduleEntry("2", "override", "7", KEY, CSRF)).toEqual({
      ok: true,
      data: { id: "7" },
    });
    expect(apiFetch).toHaveBeenLastCalledWith(
      "/api/v1/admin/specialists/2/overrides/7/",
      expect.objectContaining({ method: "DELETE", idempotencyKey: KEY }),
    );
    await deleteScheduleEntry("2", "block", "9", KEY, CSRF);
    expect(apiFetch).toHaveBeenLastCalledWith(
      "/api/v1/admin/specialists/2/blocks/9/",
      expect.objectContaining({ method: "DELETE", idempotencyKey: KEY }),
    );
    apiFetch.mockClear();
    expect(await deleteScheduleEntry("2", "block", "9", "not-a-key", CSRF)).toMatchObject({
      ok: false,
    });
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("PATCHes with force after the 409 and maps the conflict message", async () => {
    const base = specialistFormValues(jasur);
    apiFetch.mockRejectedValueOnce(
      new ApiError(409, {
        code: "conflict",
        message: "Mutaxassisda 10 ta kelgusi qabul bor.",
        errors: [],
        request_id: "r",
      } as ErrorEnvelope),
    );
    expect(
      await updateSpecialist("2", { ...base, isActive: false }, base, false, KEY, CSRF),
    ).toMatchObject({
      ok: false,
      code: "conflict",
    });
    apiFetch.mockResolvedValueOnce(respond(200, { ...specialistFixture, is_active: false }));
    await updateSpecialist("2", { ...base, isActive: false }, base, true, KEY, CSRF);
    expect(apiFetch).toHaveBeenLastCalledWith(
      "/api/v1/admin/specialists/2/",
      expect.objectContaining({
        method: "PATCH",
        body: { is_active: false, force: true },
        idempotencyKey: KEY,
      }),
    );
  });

  it("PUTs the week, writes the services and keeps the API's field errors", async () => {
    apiFetch.mockResolvedValueOnce(respond(200, specialistFixture));
    await saveWorkingHours(
      "2",
      {
        days: [
          {
            weekday: 1,
            locationId: "2",
            start: "10:00",
            end: "15:00",
            breakStart: null,
            breakEnd: null,
          },
        ],
      },
      KEY,
      CSRF,
    );
    expect(apiFetch).toHaveBeenLastCalledWith(
      "/api/v1/admin/specialists/2/working-hours/",
      expect.objectContaining({
        method: "PUT",
        body: {
          days: [
            {
              weekday: 1,
              location_id: 2,
              start: "10:00",
              end: "15:00",
              break_start: null,
              break_end: null,
            },
          ],
        },
      }),
    );
    const baseline: SpecialistServiceFormValues = {
      name: { uz: "Qayta ko‘rik", ru: "", en: "" },
      shortName: { uz: "Qayta ko‘rik", ru: "", en: "" },
      description: { uz: "", ru: "", en: "" },
      category: "dermatology",
      price: 90_000,
      durationMin: 20,
      isActive: true,
    };
    apiFetch.mockResolvedValueOnce(respond(200, specialistFixture));
    expect(
      await saveSpecialistService(
        "2",
        "4",
        { ...baseline, name: { ...baseline.name, ru: "Повторный осмотр" }, price: 95_000 },
        baseline,
        KEY,
        CSRF,
      ),
    ).toMatchObject({ ok: true, data: { id: "2", services: [{ id: "3" }, { id: "4" }] } });
    expect(apiFetch).toHaveBeenLastCalledWith(
      "/api/v1/admin/specialists/2/services/4/",
      expect.objectContaining({
        method: "PATCH",
        idempotencyKey: KEY,
        body: { name: { ru: "Повторный осмотр" }, price: 95_000 },
      }),
    );
    expect(updateTag).toHaveBeenCalled();
    apiFetch.mockResolvedValueOnce(respond(201, specialistFixture));
    await saveSpecialistService("2", null, baseline, null, KEY, CSRF);
    expect(apiFetch).toHaveBeenLastCalledWith(
      "/api/v1/admin/specialists/2/services/",
      expect.objectContaining({
        method: "POST",
        body: {
          name: baseline.name,
          short_name: baseline.shortName,
          description: baseline.description,
          category: "dermatology",
          price: 90_000,
          duration_min: 20,
          is_active: true,
        },
      }),
    );
    apiFetch.mockRejectedValueOnce(
      new ApiError(400, {
        code: "validation_error",
        message: "Maydonlarni tekshiring.",
        errors: [
          {
            field: "duration_min",
            code: "invalid",
            message: "Davomiylik 5 daqiqaga karrali bo‘lsin.",
          },
        ],
        request_id: "r",
      } as ErrorEnvelope),
    );
    expect(await saveSpecialistService("2", null, baseline, null, KEY, CSRF)).toMatchObject({
      fieldErrors: { durationMin: "Davomiylik 5 daqiqaga karrali bo‘lsin." },
    });
    apiFetch.mockRejectedValueOnce(
      new ApiError(409, {
        code: "conflict",
        message: "Bu xizmatga qabullar bor.",
        errors: [],
        request_id: "r",
      } as ErrorEnvelope),
    );
    expect(await deleteSpecialistService("2", "4", KEY, CSRF)).toMatchObject({
      code: "conflict",
    });
    expect(apiFetch).toHaveBeenLastCalledWith(
      "/api/v1/admin/specialists/2/services/4/",
      expect.objectContaining({ method: "DELETE", idempotencyKey: KEY }),
    );
    // A demo draft id never reaches the API.
    const calls = apiFetch.mock.calls.length;
    expect(await saveWorkingHours(`draft-${KEY}`, { days: [] }, KEY, CSRF)).toMatchObject({
      code: "not_found",
    });
    expect(apiFetch).toHaveBeenCalledTimes(calls);
  });
});
