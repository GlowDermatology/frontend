import {
  isTagColor,
  type CustomerAppointmentRow,
  type CustomerNote,
  type CustomerTag,
} from "@/domain/customer-crm";
import type { CustomerTagFormValues } from "@/data/customer-crm.schema";

import type {
  ApiCustomerHistoryAppointment,
  ApiCustomerNote,
  ApiCustomerTag,
  ApiCustomerTagPatch,
  ApiCustomerTagWrite,
} from "../types";

/** `CustomerTag` → the domain tag; an unknown colour (a newer API) shows as gray. */
export function mapCustomerTag(api: ApiCustomerTag): CustomerTag {
  return {
    id: api.id,
    slug: api.slug,
    name: { uz: api.name.uz, ru: api.name.ru, en: api.name.en },
    color: isTagColor(api.color) ? api.color : "gray",
    position: api.position,
  };
}

export function mapCustomerNote(api: ApiCustomerNote): CustomerNote {
  return {
    id: api.id,
    body: api.body,
    author: api.author ? { id: api.author.id, name: api.author.display_name } : null,
    canEdit: api.can_edit,
    createdAt: api.created_at,
    updatedAt: api.updated_at,
  };
}

export function mapCustomerAppointment(api: ApiCustomerHistoryAppointment): CustomerAppointmentRow {
  return {
    id: api.id,
    start: api.start,
    end: api.end,
    status: api.status,
    specialist: { id: api.specialist.id, name: api.specialist.name },
    service: { id: api.service.id, name: api.service.name },
    location: { id: api.location.id, name: api.location.name },
    price: api.price,
  };
}

/** `POST customer-tags/` body: the slug is typed once and never changes. */
export function customerTagCreateBody(values: CustomerTagFormValues): ApiCustomerTagWrite {
  return { slug: values.slug, color: values.color, name: values.name };
}

/** `PATCH customer-tags/{id}/` body: the colour and the names (the slug never changes). */
export function customerTagPatchBody(
  values: Pick<CustomerTagFormValues, "name" | "color">,
): ApiCustomerTagPatch {
  return { color: values.color, name: values.name };
}
