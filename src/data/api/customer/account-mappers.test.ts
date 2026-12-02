import { describe, expect, it } from "vitest";

import { toShopFailure } from "@/data/shop/private";
import { ApiError } from "@/data/api/errors";

import {
  inboxTarget,
  mapAddress,
  mapAppointment,
  mapCalendar,
  mapCart,
  mapCashback,
  mapMe,
  mapOrder,
  mapPage,
  mapPayLink,
  mapQrToken,
  mapSession,
  mapSlots,
  orderSessions,
} from "./account-mappers";
import type { ApiAddress, ApiCart, ApiMe, ApiOrderDetail, ApiSession } from "./account-types";

const HOSTS = ["media.glowderma.uz"];

const me: ApiMe = {
  id: 5,
  phone: null,
  email: "malika@mail.uz",
  name: " Malika ",
  language: "ru",
  image_url: null,
  image_thumbnail_url: null,
  image_medium_url: null,
  registered_at: "2026-10-01T10:00:00+05:00",
  has_password: true,
  linked_providers: ["google", "twitter" as never],
  push_enabled: false,
  consent: {
    terms_version: "20261001-1",
    accepted_at: null,
    current_version: "20261027-1",
    update_required: true,
  },
  default_address: null,
};

describe("clinic booking responses", () => {
  it("keeps the booked clinic and directions in appointment history", () => {
    const start = "2026-11-21T10:00:00+05:00";
    const location = {
      id: 2,
      name: "Chilonzor",
      address: "9-mavze, 12-uy",
      directions: "Ikkinchi qavat",
      latitude: 41.28,
      longitude: 69.2,
      phone: null,
    };
    const appointment = mapAppointment(
      {
        id: 1,
        status: "requested",
        status_label: "So‘rov yuborildi",
        specialist: {
          id: 1,
          name: "Nodira",
          role: "dermatologist",
          role_label: "Dermatolog",
          photo_url: null,
          photo_thumbnail_url: null,
          photo_medium_url: null,
        },
        service: { id: 1, name: "Konsultatsiya", short_name: "" },
        location,
        start,
        end: "2026-11-21T10:30:00+05:00",
        duration_min: 30,
        price: 150_000,
        note: null,
        can_cancel: true,
        can_reschedule: true,
        cancelled_by: null,
        cancelled_at: null,
        confirmed_at: null,
        requested_at: "2026-11-20T13:00:00+05:00",
      },
      HOSTS,
    );
    expect(appointment.location).toEqual(location);
    expect(appointment.canReschedule).toBe(true);
  });

  it("reads a missing can_reschedule as false", () => {
    const base = {
      id: 1,
      status: "confirmed",
      status_label: "Tasdiqlangan",
      specialist: { id: 1, name: "A", role_label: "", photo_url: null, photo_thumbnail_url: null },
      service: { id: 1, name: "S", short_name: "S" },
      location: {
        id: 1,
        name: "L",
        address: "",
        directions: "",
        latitude: null,
        longitude: null,
        phone: null,
      },
      start: "2026-11-21T10:00:00+05:00",
      end: "2026-11-21T10:30:00+05:00",
      duration_min: 30,
      price: 1,
      note: null,
      can_cancel: false,
      cancelled_by: null,
      cancelled_at: null,
      confirmed_at: null,
      requested_at: "2026-11-20T13:00:00+05:00",
    } as unknown as Parameters<typeof mapAppointment>[0];
    expect(mapAppointment(base, HOSTS).canReschedule).toBe(false);
  });

  it("keeps an empty schedule scoped to the selected clinic", () => {
    expect(
      mapSlots({
        date: "2026-11-21",
        specialist_id: 1,
        service_id: 1,
        location_id: 2,
        duration_min: 30,
        price: 150_000,
        slot_step_min: 30,
        working_hours: null,
        slots: [],
      }),
    ).toMatchObject({ locationId: 2, workingHours: null, slots: [] });
  });
});

describe("mapCalendar", () => {
  const api = {
    specialist_id: 1,
    location_id: 2,
    service_id: 3,
    duration_min: 30,
    days: [
      { date: "2026-12-03", status: "available", free_count: 5, first_slot: "10:30" },
      { date: "2026-12-04", status: "full", free_count: 0, first_slot: null },
      { date: "2026-12-05", status: "off", free_count: 0, first_slot: null },
      { date: "2026-12-06", status: "later", free_count: 2, first_slot: "09:00" },
      { date: "2026-12-07", status: "later", free_count: 0, first_slot: null },
    ],
    next_free: { date: "2026-12-03", start_at: "2026-12-03T10:30:00+05:00" },
  } as unknown as Parameters<typeof mapCalendar>[0];

  it("maps the day statuses and the nearest free time", () => {
    const calendar = mapCalendar(api);
    expect(calendar).toMatchObject({
      specialistId: 1,
      locationId: 2,
      serviceId: 3,
      durationMin: 30,
    });
    expect(calendar.days.slice(0, 3)).toEqual([
      { date: "2026-12-03", status: "available", freeCount: 5, firstSlot: "10:30" },
      { date: "2026-12-04", status: "full", freeCount: 0, firstSlot: null },
      { date: "2026-12-05", status: "off", freeCount: 0, firstSlot: null },
    ]);
    expect(calendar.nextFree).toEqual({
      date: "2026-12-03",
      startAt: "2026-12-03T10:30:00+05:00",
      time: "10:30",
    });
  });

  it("reads an unknown status from its free count and keeps a missing next_free null", () => {
    const calendar = mapCalendar({ ...api, next_free: null });
    expect(calendar.days[3]?.status).toBe("available");
    expect(calendar.days[4]?.status).toBe("full");
    expect(calendar.nextFree).toBeNull();
  });
});

describe("mapAddress", () => {
  const address: ApiAddress = {
    id: 7,
    label: " Uy ",
    text: "Chilonzor 9, 12-uy",
    region_code: "1",
    city_code: "12",
    comment: "",
    is_default: true,
    latitude: 41.31110049,
    longitude: 69.2797005,
    created_at: "2026-11-01T10:00:00+05:00",
    updated_at: "2026-11-01T10:00:00+05:00",
  };

  it("reads the pin rounded to 6 decimals", () => {
    expect(mapAddress(address)).toMatchObject({
      id: 7,
      label: "Uy",
      regionCode: "1",
      latitude: 41.3111,
      longitude: 69.279701,
    });
  });

  it("reads decimal strings and treats half a pin as none", () => {
    const strings = { ...address, latitude: "41.285000", longitude: "69.203400" } as never;
    expect(mapAddress(strings)).toMatchObject({ latitude: 41.285, longitude: 69.2034 });
    expect(mapAddress({ ...address, longitude: null })).toMatchObject({
      latitude: null,
      longitude: null,
    });
    expect(mapAddress({ ...address, latitude: null, longitude: null })).toMatchObject({
      latitude: null,
      longitude: null,
    });
    const older = { ...address } as Partial<ApiAddress>;
    delete older.latitude;
    delete older.longitude;
    expect(mapAddress(older as ApiAddress)).toMatchObject({ latitude: null, longitude: null });
  });
});

describe("mapMe", () => {
  it("keeps a phoneless account phoneless and drops unknown providers", () => {
    const mapped = mapMe(me);
    expect(mapped.phone).toBeNull();
    expect(mapped.email).toBe("malika@mail.uz");
    expect(mapped.name).toBe("Malika");
    expect(mapped.language).toBe("ru");
    expect(mapped.linkedProviders).toEqual(["google"]);
    expect(mapped.consent).toEqual({
      acceptedVersion: "20261001-1",
      currentVersion: "20261027-1",
      updateRequired: true,
    });
  });
});

const cart: ApiCart = {
  items: [
    {
      product_id: 4,
      name: "Krem",
      volume: "50 ml",
      main_image_url: "https://media.glowderma.uz/a.webp",
      main_image_thumbnail_url: "https://media.glowderma.uz/a_400.webp",
      main_image_medium_url: "https://media.glowderma.uz/a_1000.webp",
      main_image_renditions: { portrait: null, square: null },
      unit_price: 312000,
      promo: false,
      quantity: 3,
      line_total: 936000,
      available: 2,
      max_quantity: 2,
      max_reached: true,
      status: "insufficient",
      price_changed: true,
      previous_price: 300000,
    },
    {
      product_id: 9,
      name: "Serum",
      volume: "",
      main_image_url: "https://elsewhere.example/b.webp",
      main_image_thumbnail_url: "https://elsewhere.example/b_400.webp",
      main_image_medium_url: "https://elsewhere.example/b_1000.webp",
      main_image_renditions: { portrait: null, square: null },
      unit_price: 185000,
      promo: true,
      quantity: 1,
      line_total: 185000,
      available: 0,
      max_quantity: 0,
      max_reached: false,
      status: "weird" as never,
      price_changed: false,
      previous_price: null,
    },
  ],
  item_count: 2,
  quantity_total: 4,
  items_subtotal: 0,
  promo_subtotal: 0,
  has_problems: true,
  cashback: { available: -500, max_usable_pickup: 0 },
  updated_at: null,
  last_change: { product_id: 4, requested_quantity: 5, quantity: 2, max_reached: true },
};

describe("mapCart", () => {
  it("maps line problems, max_reached and the last change", () => {
    const mapped = mapCart(cart, HOSTS);
    expect(mapped.lines[0]).toMatchObject({
      productId: 4,
      status: "insufficient",
      maxReached: true,
      priceChanged: true,
      previousPrice: 300000,
      image: "https://media.glowderma.uz/a_400.webp", // the 400 px variant
    });
    // Unknown status literal → the safest reading; foreign image host → no next/image.
    expect(mapped.lines[1]).toMatchObject({ status: "unavailable", image: null });
    expect(mapped.quantityTotal).toBe(4);
    expect(mapped.cashbackAvailable).toBe(-500);
    expect(mapped.checkoutOrder).toBeNull(); // older API responses can omit the additive field
    expect(mapped.lastChange).toEqual({
      productId: 4,
      requested: 5,
      quantity: 2,
      maxReached: true,
    });
  });
});

describe("mapPayLink", () => {
  it("follows only an https provider page", () => {
    const base = {
      order_id: 1,
      payment_id: 2,
      provider: "click" as const,
      amount: 1000,
      pay_by: "2026-10-27T12:00:00+05:00",
      account_ref: "1-abc",
      app_url: null,
      return_url: "https://glowderma.uz/buyurtmalar/1?paid=1",
    };
    expect(mapPayLink({ ...base, web_url: "https://my.click.uz/services/pay?x=1" })?.webUrl).toBe(
      "https://my.click.uz/services/pay?x=1",
    );
    expect(mapPayLink({ ...base, web_url: "http://my.click.uz/" })).toBeNull();
    expect(mapPayLink({ ...base, web_url: "javascript:alert(1)" })).toBeNull();
  });
});

describe("mapOrder", () => {
  it("maps the timeline, progress, actions and drops a non-https tracking URL", () => {
    const api = {
      id: 10248,
      created_at: "2026-10-23T14:02:00+05:00",
      status: "handed_to_courier",
      status_label: "Kuryerga topshirildi",
      fulfilment: "delivery",
      fulfilment_label: "Yetkazib berish",
      total: 784400,
      item_count: 3,
      preview_images: ["https://media.glowderma.uz/a.webp", "https://evil.example/x.webp"],
      payment: {
        status: "paid",
        status_label: "To‘langan",
        provider: "click",
        amount: 784400,
        confirmed_at: "2026-10-23T14:05:00+05:00",
        in_progress: false,
        in_progress_label: null,
      },
      pay_by: null,
      tracking_number: "48213907",
      items: [],
      items_subtotal: 808000,
      promo_subtotal: 0,
      delivery_fee: 25000,
      cashback_used: 48600,
      address: "Toshkent",
      address_comment: null,
      pickup_address: null,
      customer_note: null,
      refund: null,
      shipment: { carrier: "BTS", tracking_number: "48213907", tracking_url: "http://bts.uz/t" },
      cashback: { used: 48600, earned: 5680, earned_state: "credited" },
      cancellation: null,
      progress: [{ step: "paid", label: "To‘lov qabul qilindi", state: "done", at: null }],
      timeline: [
        {
          type: "handed_to_courier",
          at: "2026-10-24T10:00:00+05:00",
          title: "Kuryerga topshirildi",
          subtitle: "BTS",
        },
      ],
      actions: { pay: false, cancel: false, reorder: true },
    } as unknown as ApiOrderDetail;
    const order = mapOrder(api, HOSTS);
    expect(order.previewImages).toEqual(["https://media.glowderma.uz/a.webp"]);
    expect(order.shipment?.trackingUrl).toBeNull();
    expect(order.timeline[0]).toMatchObject({ title: "Kuryerga topshirildi", subtitle: "BTS" });
    expect(order.actions).toEqual({ pay: false, cancel: false, reorder: true });
    expect(order.cashback).toEqual({ used: 48600, earned: 5680, earnedState: "credited" });
    const savedCart = mapCart({ ...cart, checkout_order: api }, HOSTS);
    expect(savedCart.checkoutOrder?.id).toBe(10248);
    expect(savedCart.checkoutOrder?.previewImages).toEqual(["https://media.glowderma.uz/a.webp"]);
    expect(savedCart.checkoutOrder?.actions).toEqual(order.actions);
  });
});

describe("sessions", () => {
  const row = (id: string, current: boolean): ApiSession => ({
    id,
    device: id === "a" ? "Chrome (Windows)" : "",
    platform: id === "c" ? ("tv" as never) : "web",
    location: "",
    created_at: "2026-10-27T10:12:00+05:00",
    updated_at: "2026-10-27T18:40:00+05:00",
    current,
  });

  it("maps a row with dashes for unknown fields and puts the current session first", () => {
    const mapped = [row("a", false), row("b", true), row("c", false)].map(mapSession);
    expect(mapped[0]).toMatchObject({ device: "Chrome (Windows)", location: "—", platform: "web" });
    expect(mapped[1]?.device).toBe("—");
    expect(mapped[2]?.platform).toBeNull();
    expect(orderSessions(mapped).map((session) => session.id)).toEqual(["b", "a", "c"]);
  });
});

describe("mapCashback / mapQrToken / inboxTarget / mapPage", () => {
  it("clamps the tier progress", () => {
    const mapped = mapCashback({
      balance: 48600,
      held: 20000,
      available: 28600,
      negative: false,
      lifetime_total: 13580000,
      tier: { percent: "1.00", from: 0, to: 20000000 },
      next_tier: { percent: "2.00", from: 20000000, remaining: 6420000, progress: 1.7 },
      tiers: [],
      earn_on_cashback_paid: false,
      holds: [],
      qr_ttl_seconds: 60,
    });
    expect(mapped.nextTier?.progress).toBe(1);
    expect(mapped.available).toBe(28600);
  });

  it("shows only a well-formed QR token", () => {
    const token = {
      token: "GD1:3q2-7wEjRZ8nYlZTS3l6qg",
      expires_at: "x",
      ttl_seconds: 60,
      refresh_in_seconds: 50,
    };
    expect(mapQrToken(token)).toMatchObject({ refreshInSeconds: 50, ttlSeconds: 60 });
    expect(mapQrToken({ ...token, token: "GD1:<script>" })).toBeNull();
  });

  it("follows inbox links to known targets and https pages only", () => {
    const link = {
      kind: "order" as const,
      order_id: 10248,
      product_id: null,
      appointment_id: null,
      url: null,
    };
    expect(inboxTarget(link)).toEqual({ kind: "order", orderId: 10248 });
    expect(inboxTarget({ ...link, kind: "url", url: "http://x.uz" })).toEqual({ kind: "none" });
    expect(inboxTarget({ ...link, kind: "url", url: "https://glowderma.uz/aksiya" })).toEqual({
      kind: "url",
      url: "https://glowderma.uz/aksiya",
    });
    expect(inboxTarget({ ...link, kind: "product", product_id: null })).toEqual({ kind: "none" });
    expect(inboxTarget(null)).toEqual({ kind: "none" });
  });

  it("maps a page envelope", () => {
    expect(
      mapPage({ results: [1, 2], count: 2, page: 1, page_count: 0, page_size: 20 }, (n) => n * 2),
    ).toEqual({ items: [2, 4], total: 2, page: 1, pageCount: 1, pageSize: 20 });
  });
});

describe("toShopFailure", () => {
  const error = (
    status: number,
    code: string,
    extra: Partial<{ errors: never[]; details: unknown }> = {},
  ) =>
    new ApiError(
      status,
      { code, message: "Xabar", errors: extra.errors ?? [], request_id: "r" },
      { details: extra.details, retryAfter: status === 429 ? 30 : undefined },
    );

  it("turns a 401 on a session route into session_expired, but keeps login refusals", () => {
    expect(toShopFailure(error(401, "SESSION_EXPIRED"), "uz")).toMatchObject({
      code: "session_expired",
    });
    expect(toShopFailure(error(401, "invalid_credentials"), "uz", { route: "auth" })).toMatchObject(
      {
        code: "invalid_credentials",
        error: "Xabar",
      },
    );
  });

  it("passes the localized message, field errors, details and Retry-After through", () => {
    const failure = toShopFailure(
      new ApiError(
        400,
        {
          code: "validation_error",
          message: "Maydonlarni tekshiring.",
          errors: [{ field: "code", code: "otp_invalid", message: "Kod noto‘g‘ri." }],
          request_id: "r",
        },
        { details: { attempts_left: 4 } },
      ),
      "uz",
    );
    expect(failure).toMatchObject({
      fieldErrors: { code: "Kod noto‘g‘ri." },
      details: { attempts_left: 4 },
    });
    expect(toShopFailure(error(409, "phone_required"), "uz")).toMatchObject({
      code: "phone_required",
    });
    expect(toShopFailure(error(429, "otp_resend_too_soon"), "uz").retryAfter).toBe(30);
    expect(toShopFailure(error(0, "network_error"), "ru")).toMatchObject({ code: "network_error" });
  });
});
