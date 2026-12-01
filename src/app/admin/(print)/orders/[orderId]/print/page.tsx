import type { Metadata, Route } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { getMe, requireStaff } from "@/data/auth";
import { workspaceRedirect } from "@/data/auth/next-param";
import { requestNow } from "@/data/now";
import { getOrder } from "@/data/orders";
import { printCopy } from "@/features/admin/orders/print/copy";
import { parsePrintDoc } from "@/features/admin/orders/print/document";
import { PrintDocument } from "@/features/admin/orders/print/print-document";
import { PrintToolbar } from "@/features/admin/orders/print/print-toolbar";
import { getStoreInfo } from "@/features/admin/orders/print/store-info";
import { copyFor, getAdminLocale, getFormat } from "@/lib/i18n/admin-locale";

export async function generateMetadata({
  params,
  searchParams,
}: PageProps<"/admin/orders/[orderId]/print">): Promise<Metadata> {
  const [{ orderId }, query, t] = await Promise.all([params, searchParams, copyFor(printCopy)]);
  const id = /^\d{1,12}$/.test(orderId) ? Number(orderId) : 0;
  return {
    title: parsePrintDoc(query.doc) === "packing" ? t.packingTitle(id) : t.invoiceTitle(id),
  };
}

/**
 * Same boundary as the `(panel)` pages: a staff session (else the sign-in with `next` back here),
 * and a specialist is sent to their own workspace. Reading the order is the same API call as the
 * order page's, so the backend's own permissions apply too.
 */
async function Document({
  params,
  searchParams,
}: Pick<PageProps<"/admin/orders/[orderId]/print">, "params" | "searchParams">) {
  await requireStaff();
  const me = await getMe();
  const elsewhere = workspaceRedirect("admin", me?.role);
  if (elsewhere) redirect(elsewhere);

  const [{ orderId }, query] = await Promise.all([params, searchParams]);
  const id = /^\d+$/.test(orderId) ? Number(orderId) : Number.NaN;
  if (!Number.isSafeInteger(id)) notFound();
  const [order, locale, now] = await Promise.all([getOrder(id), getAdminLocale(), requestNow()]);
  if (!order) notFound();
  const [t, fmt, store] = await Promise.all([
    copyFor(printCopy),
    getFormat(),
    getStoreInfo(locale),
  ]);
  return (
    <PrintDocument
      doc={parsePrintDoc(query.doc)}
      order={order}
      store={store}
      t={t}
      fmt={fmt}
      locale={locale}
      now={now.toISOString()}
      toolbar={<PrintToolbar backHref={`/admin/orders/${order.id}` as Route} labels={t.toolbar} />}
    />
  );
}

export default function OrderPrintPage(props: PageProps<"/admin/orders/[orderId]/print">) {
  return (
    <Suspense fallback={null}>
      <Document params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
