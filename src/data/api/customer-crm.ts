import "server-only";

import { apiFetch, cachedGet, type QueryValue } from "./client";
import type {
  ApiCustomerNote,
  ApiCustomerTag,
  ApiCustomerTagPatch,
  ApiCustomerTagResults,
  ApiCustomerTagWrite,
  ApiPaginatedCustomerHistory,
  ApiPaginatedCustomerNotes,
  ApiPaginatedCustomerTags,
} from "./types";

/**
 * Typed calls to the customer CRM endpoints (backend B5): the staff tags (`customer-tags/`), a
 * customer's tag set, notes and appointment history. A non-2xx answer throws `ApiError`.
 */

const BASE = "/api/v1/admin";
const id = (value: string | number) => encodeURIComponent(String(value));

export function apiListCustomerTags(token: string, params: Record<string, QueryValue>) {
  return cachedGet<ApiPaginatedCustomerTags>(`${BASE}/customer-tags/`, params, token);
}

export function apiCreateCustomerTag(token: string, body: ApiCustomerTagWrite) {
  return apiFetch<ApiCustomerTag>(`${BASE}/customer-tags/`, { method: "POST", body, token });
}

export function apiPatchCustomerTag(token: string, tagId: number, body: ApiCustomerTagPatch) {
  return apiFetch<ApiCustomerTag>(`${BASE}/customer-tags/${id(tagId)}/`, {
    method: "PATCH",
    body,
    token,
  });
}

export function apiDeleteCustomerTag(token: string, tagId: number) {
  return apiFetch<undefined>(`${BASE}/customer-tags/${id(tagId)}/`, { method: "DELETE", token });
}

export function apiReorderCustomerTags(token: string, slugs: string[]) {
  return apiFetch<ApiCustomerTagResults>(`${BASE}/customer-tags/order/`, {
    method: "PUT",
    body: { slugs },
    token,
  });
}

export function apiSetCustomerTags(token: string, customerId: string, tagIds: number[]) {
  return apiFetch<ApiCustomerTagResults>(`${BASE}/customers/${id(customerId)}/tags/`, {
    method: "PUT",
    body: { tag_ids: tagIds },
    token,
  });
}

export function apiListCustomerAppointments(
  token: string,
  customerId: string,
  params: { page?: number; page_size: number },
) {
  return apiFetch<ApiPaginatedCustomerHistory>(
    `${BASE}/customers/${id(customerId)}/appointments/`,
    {
      token,
      query: params,
    },
  );
}

export function apiListCustomerNotes(
  token: string,
  customerId: string,
  params: { page?: number; page_size: number },
) {
  return apiFetch<ApiPaginatedCustomerNotes>(`${BASE}/customers/${id(customerId)}/notes/`, {
    token,
    query: params,
  });
}

export function apiCreateCustomerNote(token: string, customerId: string, body: string) {
  return apiFetch<ApiCustomerNote>(`${BASE}/customers/${id(customerId)}/notes/`, {
    method: "POST",
    body: { body },
    token,
  });
}

export function apiPatchCustomerNote(
  token: string,
  customerId: string,
  noteId: number,
  body: string,
) {
  return apiFetch<ApiCustomerNote>(`${BASE}/customers/${id(customerId)}/notes/${id(noteId)}/`, {
    method: "PATCH",
    body: { body },
    token,
  });
}

export function apiDeleteCustomerNote(token: string, customerId: string, noteId: number) {
  return apiFetch<undefined>(`${BASE}/customers/${id(customerId)}/notes/${id(noteId)}/`, {
    method: "DELETE",
    token,
  });
}
