"use client";

import Link from "next/link";
import type { Route } from "next";
import { useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { ScrollRegion } from "@/components/ui/scroll-region";
import { loadCustomerAppointments } from "@/data/customer-crm.actions";
import type { Page } from "@/data/types";
import { appointmentDayHref, type CustomerAppointmentRow } from "@/domain/customer-crm";
import { useCopy } from "@/lib/i18n/admin-context";
import { useFormat } from "@/lib/i18n/admin-hooks";

import { appointmentsCopy } from "../appointments/copy";
import { STATUS_LOOK } from "../appointments/status";
import { runAction } from "../shared/action-client";
import { customerCrmCopy } from "./crm-copy";

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; page: Page<CustomerAppointmentRow> };

/**
 * The customer's appointments of any status, newest first (`customers/{id}/appointments/`, pages
 * of 20). The first page is read when the tab opens, so the card does not pay for it until it is
 * wanted; a failed read is shown with a retry. Each date links to that day on the board.
 */
export function AppointmentsTab({ customerId }: { customerId: string }) {
  const t = useCopy(customerCrmCopy).appointments;
  const status = useCopy(appointmentsCopy).status;
  const fmt = useFormat();
  const [state, setState] = useState<State>({ status: "loading" });
  const [busy, setBusy] = useState(false);

  const load = async (target: number): Promise<State> => {
    const result = await runAction((csrf) => loadCustomerAppointments(customerId, target, csrf));
    return result.ok
      ? { status: "ready", page: result.data }
      : { status: "error", message: result.error };
  };

  useEffect(() => {
    let cancelled = false;
    void runAction((csrf) => loadCustomerAppointments(customerId, 1, csrf)).then((result) => {
      if (cancelled) return;
      setState(
        result.ok
          ? { status: "ready", page: result.data }
          : { status: "error", message: result.error },
      );
    });
    return () => {
      cancelled = true;
    };
  }, [customerId]);

  const goTo = async (target: number) => {
    if (busy) return;
    setBusy(true);
    const next = await load(target);
    setBusy(false);
    // A failed page keeps the rows already shown and says why below them.
    setState((current) => (next.status === "error" && current.status === "ready" ? current : next));
    if (next.status === "error") setPageError(next.message);
    else setPageError(null);
  };
  const [pageError, setPageError] = useState<string | null>(null);

  if (state.status === "loading") {
    return (
      <p role="status" className="m-0 px-5 py-10 text-center text-body-sm text-ink-muted">
        {t.loading}
      </p>
    );
  }
  if (state.status === "error") {
    return (
      <div role="alert" className="flex flex-col items-center gap-3 px-5 py-10 text-center">
        <p className="m-0 flex items-center gap-2 text-body-sm font-semibold text-ink">
          <Icon name="alert-circle" size={18} className="text-danger" />
          {t.loadFailed}
        </p>
        <p className="m-0 text-body-sm text-ink-muted">{state.message}</p>
        <Button
          variant="secondary"
          onClick={() => {
            setState({ status: "loading" });
            void load(1).then(setState);
          }}
        >
          <Icon name="refresh" size={18} />
          {t.retry}
        </Button>
      </div>
    );
  }

  const { page } = state;
  if (page.total === 0) {
    return <p className="m-0 px-5 py-10 text-center text-body-sm text-ink-muted">{t.empty}</p>;
  }
  return (
    <div aria-busy={busy || undefined} className="flex flex-col">
      <ScrollRegion label={t.list}>
        <table className="data-table min-w-[720px]">
          <thead>
            <tr>
              <th scope="col">{t.columns.date}</th>
              <th scope="col">{t.columns.service}</th>
              <th scope="col">{t.columns.specialist}</th>
              <th scope="col">{t.columns.location}</th>
              <th scope="col" className="text-right!">
                {t.columns.price}
              </th>
              <th scope="col">{t.columns.status}</th>
            </tr>
          </thead>
          <tbody>
            {page.items.map((row) => {
              const when = fmt.dateTimeShort(row.start);
              return (
                <tr key={row.id}>
                  <td className="tabular-nums">
                    <Link
                      href={appointmentDayHref(row.start) as Route}
                      aria-label={t.openDay(when)}
                      className="font-bold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-gold"
                    >
                      {when}
                    </Link>
                  </td>
                  <td>{row.service.name}</td>
                  <td>{row.specialist.name}</td>
                  <td>{row.location.name}</td>
                  <td className="text-right tabular-nums">{fmt.som(row.price)}</td>
                  <td>
                    <Badge tone={STATUS_LOOK[row.status].tone}>{status[row.status]}</Badge>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </ScrollRegion>
      {pageError && (
        <p
          role="alert"
          className="m-0 flex items-start gap-1.5 px-5 py-3 text-body-sm font-semibold text-ink"
        >
          <Icon name="alert-circle" size={16} className="mt-px shrink-0 text-danger" />
          {t.loadFailed}: {pageError}
        </p>
      )}
      {page.pageCount > 1 && (
        <nav
          aria-label={t.pagination}
          className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3"
        >
          <Button
            variant="outline"
            size="sm"
            onClick={() => void goTo(page.page - 1)}
            disabledReason={page.page <= 1 ? t.firstPage : busy ? t.loading : false}
          >
            <Icon name="chevron-left" size={16} />
            {t.previous}
          </Button>
          <span className="text-body-sm text-ink-muted tabular-nums">
            {t.page(page.page, page.pageCount)}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void goTo(page.page + 1)}
            disabledReason={page.page >= page.pageCount ? t.lastPage : busy ? t.loading : false}
          >
            {t.next}
            <Icon name="chevron-right" size={16} />
          </Button>
        </nav>
      )}
    </div>
  );
}
