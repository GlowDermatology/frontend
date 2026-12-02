import type { Route } from "next";

import type { ToastInput } from "@/components/ui/toast";
import type { Workspace } from "@/data/auth/next-param";
import { toLocalIsoDate } from "@/lib/format";

import { dayHref } from "../appointments/query";
import type { ActivityToastPlan } from "./activity-model";

/** The words of the toasts (the `activity` part of `liveCopy`), in the admin language. */
export interface ActivityTexts {
  order: (id: number, total: string) => string;
  orders: (count: number) => string;
  orderDescription: (customer: string) => string;
  appointment: string;
  appointments: (count: number) => string;
  appointmentDescription: (customer: string, specialist: string) => string;
  open: string;
}

const ORDERS: Route = "/admin/orders";

/**
 * The toast of one plan: «New order #10249 · 450 000 so‘m» with the customer, or «3 new orders»;
 * its «Open» action goes to the order, the orders list, or the appointments board on the visit's
 * day (the specialist's own board in their workspace).
 */
export function activityToast(
  plan: ActivityToastPlan,
  texts: ActivityTexts,
  money: (value: number) => string,
  workspace: Workspace,
): ToastInput {
  switch (plan.kind) {
    case "order":
      return {
        tone: "info",
        title: texts.order(plan.id, money(plan.total)),
        ...(plan.customerName ? { description: texts.orderDescription(plan.customerName) } : {}),
        action: { label: texts.open, href: `/admin/orders/${plan.id}` as Route },
      };
    case "orders":
      return {
        tone: "info",
        title: texts.orders(plan.count),
        action: { label: texts.open, href: ORDERS },
      };
    case "appointment": {
      const day = toLocalIsoDate(plan.start);
      return {
        tone: "info",
        title: texts.appointment,
        description: texts.appointmentDescription(plan.customerName, plan.specialistName),
        action: { label: texts.open, href: dayHref(day, "", "", workspace) },
      };
    }
    case "appointments":
      return {
        tone: "info",
        title: texts.appointments(plan.count),
        action: { label: texts.open, href: dayHref("", "", "", workspace) },
      };
  }
}
