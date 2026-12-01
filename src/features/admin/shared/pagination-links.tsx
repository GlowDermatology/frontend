"use client";

import {
  PaginationView,
  resolvePaginationText,
  type PaginationLabels,
  type PaginationModel,
} from "@/components/ui/pagination";
import { useCopy } from "@/lib/i18n/admin-context";

import { sharedCopy } from "./copy";
import { useOptionalListNavigation } from "./list-transition";

/**
 * The shared pagination in the admin language: its labels come from the admin copy, its size and
 * go-to-page navigation goes through the surrounding `<ListTransition>` when there is one (the
 * rows stay visible, dimmed, until the new ones arrive).
 */
export function PaginationLinks({ model }: { model: PaginationModel }) {
  const t = useCopy(sharedCopy).pagination;
  const list = useOptionalListNavigation();
  const labels: PaginationLabels = {
    nav: t.nav,
    first: t.first,
    previous: t.previous,
    next: t.next,
    last: t.last,
    page: t.page,
    pageOf: t.pageOf,
    firstPageReason: t.firstPage,
    lastPageReason: t.lastPage,
    pageSize: t.pageSize,
    rows: t.rows,
    goTo: t.goTo,
    goToSubmit: t.goToSubmit,
    goToInvalid: t.goToInvalid,
  };
  return (
    <PaginationView
      model={model}
      text={resolvePaginationText(labels, model)}
      variant="admin"
      onNavigate={list?.navigate}
    />
  );
}
