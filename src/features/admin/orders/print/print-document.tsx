import type { ReactNode } from "react";

import { orderLabelsCopy } from "@/domain/copy/orders";
import { carrierLabel, PAYMENT_PROVIDER_NAME, type Order } from "@/domain/order";
import type { AdminFormatter } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";

import { buildInvoice, buildPackingSlip, type PrintDoc } from "./document";
import type { PrintCopy } from "./copy";
import { PRINT_CSS } from "./print-css";
import type { StoreInfo } from "./store-info";

interface PrintDocumentProps {
  doc: PrintDoc;
  order: Order;
  store: StoreInfo | null;
  t: PrintCopy;
  fmt: AdminFormatter;
  locale: Locale;
  /** The server's now (ISO), for the «prepared» line. */
  now: string;
  /** The screen toolbar, rendered above the sheet. */
  toolbar: ReactNode;
}

const th = "border-b border-ink px-2 py-2 text-left text-[12px] font-bold uppercase";
const td = "border-b border-line px-2 py-2 align-top";
const num = "text-right tabular-nums";

function Meta({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-[11px] font-bold tracking-wide text-ink-muted uppercase">{label}</dt>
      <dd className="m-0 text-[14px] leading-5 break-words">{children}</dd>
    </div>
  );
}

/**
 * The order's printable document (`?doc=invoice|packing`). It is wrapped in `data-theme="light"`,
 * so the admin's dark palette never reaches the paper (or the preview on screen); `PRINT_CSS`
 * sets A4, black text and page-break rules. Everything printed is read from the order and the
 * storefront's public settings: nothing is invented.
 */
export function PrintDocument({
  doc,
  order,
  store,
  t,
  fmt,
  locale,
  now,
  toolbar,
}: PrintDocumentProps) {
  const labels = orderLabelsCopy[locale];
  const delivery = order.fulfilment === "delivery";
  const heading = doc === "invoice" ? t.invoiceHeading : t.packingHeading;
  return (
    <div
      data-theme="light"
      className="gd-print-page min-h-dvh bg-surface px-4 py-6 text-ink sm:px-6"
    >
      <style>{PRINT_CSS}</style>
      {toolbar}
      <article
        aria-label={heading}
        className="gd-print-sheet shadow-md mx-auto flex w-full max-w-[820px] flex-col gap-6 rounded-lg bg-surface-raised p-8 text-[14px] leading-5"
      >
        <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-ink pb-4">
          <div className="flex flex-col gap-1">
            <p className="m-0 font-serif text-[26px] leading-8">Glow Derma</p>
            {store?.address && <p className="m-0 text-[13px]">{store.address}</p>}
            {(store?.phone || store?.supportPhone) && (
              <p className="m-0 text-[13px]">
                {store.phone && <span>{fmt.phone(store.phone)}</span>}
                {store.phone && store.supportPhone && " · "}
                {store.supportPhone && (
                  <span>
                    {t.support}: {fmt.phone(store.supportPhone)}
                  </span>
                )}
              </p>
            )}
            {store?.website && <p className="m-0 text-[13px]">{store.website}</p>}
          </div>
          <div className="flex flex-col items-end gap-1 text-right">
            <h1 className="m-0 text-[20px] leading-7 font-bold tracking-normal">{heading}</h1>
            <p className="m-0 text-[16px] font-bold tabular-nums">{t.orderNo(order.id)}</p>
            <p className="m-0 text-[13px]">
              {t.date}: <time dateTime={order.createdAt}>{fmt.dateTimeLong(order.createdAt)}</time>
            </p>
          </div>
        </header>

        <section className="gd-keep grid gap-4 sm:grid-cols-2">
          <dl className="m-0 flex flex-col gap-3">
            <Meta label={t.customer}>
              <span className="font-bold">{order.customer.name}</span>
              <br />
              {order.customer.phone && (
                <span className="tabular-nums">{fmt.phone(order.customer.phone)}</span>
              )}
            </Meta>
          </dl>
          <dl className="m-0 flex flex-col gap-3">
            <Meta label={delivery ? t.address : t.pickupAt}>
              {delivery ? (order.address ?? "—") : (store?.address ?? t.pickup)}
            </Meta>
            <Meta label={t.delivery}>
              {labels.fulfilment[order.fulfilment]}
              {delivery && ` · ${carrierLabel(order, locale)}`}
            </Meta>
          </dl>
        </section>

        {doc === "invoice" ? (
          <InvoiceBody order={order} t={t} fmt={fmt} locale={locale} />
        ) : (
          <PackingBody order={order} t={t} fmt={fmt} />
        )}

        <footer className="mt-2 border-t border-line pt-3 text-[12px] text-ink-muted">
          {t.printedAt(fmt.dateTimeLong(now))}
        </footer>
      </article>
    </div>
  );
}

function InvoiceBody({
  order,
  t,
  fmt,
  locale,
}: {
  order: Order;
  t: PrintCopy;
  fmt: AdminFormatter;
  locale: Locale;
}) {
  const invoice = buildInvoice(order);
  const labels = orderLabelsCopy[locale];
  const payment = order.payment;
  return (
    <>
      <table className="w-full border-collapse" aria-label={t.table.label}>
        <thead>
          <tr>
            <th scope="col" className={th}>
              {t.table.product}
            </th>
            <th scope="col" className={th}>
              {t.table.sku}
            </th>
            <th scope="col" className={`${th} text-right`}>
              {t.table.quantity}
            </th>
            <th scope="col" className={`${th} text-right`}>
              {t.table.price}
            </th>
            <th scope="col" className={`${th} text-right`}>
              {t.table.lineTotal}
            </th>
          </tr>
        </thead>
        <tbody>
          {invoice.lines.map((line, index) => (
            <tr key={`${line.billzId}-${index}`}>
              <td className={`${td} break-words`}>
                {line.name}
                {line.promo && <span className="text-[12px] text-ink-muted"> · {t.promo}</span>}
              </td>
              <td className={`${td} tabular-nums`}>{line.billzId}</td>
              <td className={`${td} ${num}`}>{fmt.number(line.quantity)}</td>
              <td className={`${td} ${num}`}>{fmt.number(line.unitPrice)}</td>
              <td className={`${td} ${num} font-bold`}>{fmt.number(line.lineTotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="gd-keep flex flex-wrap items-start justify-between gap-6">
        <dl className="m-0 flex min-w-[220px] flex-col gap-1.5">
          <p className="m-0 text-[11px] font-bold tracking-wide text-ink-muted uppercase">
            {t.payment.heading}
          </p>
          <div className="flex gap-2">
            <dt className="text-ink-muted">{t.payment.status}:</dt>
            <dd className="m-0 font-semibold">{labels.paymentStatus[payment.status]}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-ink-muted">{t.payment.provider}:</dt>
            <dd className="m-0 font-semibold">{PAYMENT_PROVIDER_NAME[payment.provider]}</dd>
          </div>
          {payment.transactionId && (
            <div className="flex gap-2">
              <dt className="text-ink-muted">{t.payment.transaction}:</dt>
              <dd className="m-0 break-all tabular-nums">{payment.transactionId}</dd>
            </div>
          )}
          {payment.confirmedAt && (
            <div className="flex gap-2">
              <dt className="text-ink-muted">{t.payment.confirmed}:</dt>
              <dd className="m-0">{fmt.dateTimeLong(payment.confirmedAt)}</dd>
            </div>
          )}
        </dl>
        <dl className="m-0 flex w-full max-w-[340px] flex-col gap-1.5">
          {invoice.totals.map((row) => {
            const total = row.kind === "total";
            return (
              <div
                key={row.kind}
                className={`flex justify-between gap-4 ${total ? "border-t-2 border-ink pt-2 text-[16px] font-bold" : ""} ${row.kind === "promo" ? "text-[12px] text-ink-muted" : ""}`}
              >
                <dt>{t.totals[row.kind]}</dt>
                <dd className="m-0 tabular-nums">{fmt.som(row.amount)}</dd>
              </div>
            );
          })}
        </dl>
      </div>
    </>
  );
}

function PackingBody({ order, t, fmt }: { order: Order; t: PrintCopy; fmt: AdminFormatter }) {
  const slip = buildPackingSlip(order);
  const delivery = order.delivery;
  return (
    <>
      <table className="w-full border-collapse" aria-label={t.table.label}>
        <thead>
          <tr>
            <th scope="col" className={`${th} w-14`}>
              {t.table.picked}
            </th>
            <th scope="col" className={th}>
              {t.table.sku}
            </th>
            <th scope="col" className={th}>
              {t.table.product}
            </th>
            <th scope="col" className={`${th} text-right`}>
              {t.table.quantity}
            </th>
          </tr>
        </thead>
        <tbody>
          {slip.lines.map((line, index) => (
            <tr key={`${line.sku}-${index}`}>
              <td className={td}>
                {/* A drawn square to tick by hand, not a control. */}
                <span
                  aria-hidden="true"
                  className="inline-block size-5 rounded-[3px] border-2 border-ink"
                />
              </td>
              <td className={`${td} tabular-nums`}>{line.sku}</td>
              <td className={`${td} break-words`}>{line.name}</td>
              <td className={`${td} ${num} text-[16px] font-bold`}>{fmt.number(line.quantity)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="m-0 text-right text-[14px] font-bold tabular-nums">
        {t.packing.units(fmt.number(slip.units))}
      </p>

      {delivery && (delivery.courierName || delivery.courierVehicle) && (
        <dl className="gd-keep m-0 grid gap-3 sm:grid-cols-2">
          {delivery.courierName && <Meta label={t.packing.courier}>{delivery.courierName}</Meta>}
          {delivery.courierVehicle && (
            <Meta label={t.packing.vehicle}>{delivery.courierVehicle}</Meta>
          )}
        </dl>
      )}

      <div className="gd-keep flex flex-col gap-2">
        <p className="m-0 text-[11px] font-bold tracking-wide text-ink-muted uppercase">
          {t.packing.notes}
        </p>
        <div aria-hidden="true" className="h-16 rounded-[3px] border border-ink" />
      </div>
      <div className="gd-keep grid gap-6 pt-4 sm:grid-cols-2">
        <p className="m-0 border-t border-ink pt-1 text-[12px]">{t.packing.packedBy}</p>
        <p className="m-0 border-t border-ink pt-1 text-[12px]">{t.packing.checkedBy}</p>
      </div>
    </>
  );
}
