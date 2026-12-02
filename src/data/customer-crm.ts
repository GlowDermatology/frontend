import "server-only";

import { cache } from "react";

import {
  CUSTOMER_APPOINTMENTS_PAGE_SIZE,
  CUSTOMER_NOTES_PAGE_SIZE,
  type CustomerAppointmentRow,
  type CustomerNote,
  type CustomerTag,
} from "@/domain/customer-crm";

import {
  apiListCustomerAppointments,
  apiListCustomerNotes,
  apiListCustomerTags,
} from "./api/customer-crm";
import { isApiError } from "./api/errors";
import {
  mapCustomerAppointment,
  mapCustomerNote,
  mapCustomerTag,
} from "./api/mappers/customer-crm";
import { mapPage } from "./api/mappers/page";
import { collectAllPages } from "./api/pages";
import { requireApiToken } from "./auth";
import * as mock from "./mock/customer-crm";
import { dataSource } from "./source";
import type { Page } from "./types";

/**
 * Customer CRM read seam (backend B5): the staff tags (every one, a handful of rows), and a
 * customer's appointment history and notes (pages of 20, newest first). The mock bodies live in
 * `./mock/customer-crm.ts`.
 */

const TAGS_PAGE_SIZE = 200;
const idOk = (id: string) => /^\d{1,18}$/.test(id);

/** `GET /api/v1/admin/customer-tags/?page_size=200` (every page, by position), per render cached. */
export const listCustomerTags = cache(async (): Promise<CustomerTag[]> => {
  if ((await dataSource()) === "api") {
    const token = await requireApiToken();
    const rows = await collectAllPages(
      async (page) => (await apiListCustomerTags(token, { page, page_size: TAGS_PAGE_SIZE })).data,
      { pageSize: TAGS_PAGE_SIZE, path: "customer-tags/" },
    );
    return rows.map(mapCustomerTag).sort((a, b) => a.position - b.position);
  }
  return mock.listTags();
});

/** `GET customers/{id}/appointments/?page=&page_size=20`; `null` on 404. */
export async function listCustomerAppointments(
  customerId: string,
  page = 1,
  token?: string,
): Promise<Page<CustomerAppointmentRow> | null> {
  if ((await dataSource()) === "api") {
    if (!idOk(customerId)) return null;
    const bearer = token ?? (await requireApiToken());
    try {
      const { data } = await apiListCustomerAppointments(bearer, customerId, {
        page: page > 1 ? page : undefined,
        page_size: CUSTOMER_APPOINTMENTS_PAGE_SIZE,
      });
      return mapPage(data, mapCustomerAppointment);
    } catch (error) {
      if (isApiError(error) && error.status === 404) return null;
      throw error;
    }
  }
  return mock.listAppointments(customerId, page);
}

/** `GET customers/{id}/notes/?page=&page_size=20`, newest first; `null` on 404. */
export async function listCustomerNotes(
  customerId: string,
  page = 1,
  token?: string,
): Promise<Page<CustomerNote> | null> {
  if ((await dataSource()) === "api") {
    if (!idOk(customerId)) return null;
    const bearer = token ?? (await requireApiToken());
    try {
      const { data } = await apiListCustomerNotes(bearer, customerId, {
        page: page > 1 ? page : undefined,
        page_size: CUSTOMER_NOTES_PAGE_SIZE,
      });
      return mapPage(data, mapCustomerNote);
    } catch (error) {
      if (isApiError(error) && error.status === 404) return null;
      throw error;
    }
  }
  return mock.listNotes(customerId, page, CUSTOMER_NOTES_PAGE_SIZE);
}
