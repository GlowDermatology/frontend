import { Suspense, type ReactNode } from "react";

import { CountPill } from "@/components/ui/badge";
import { DisabledReasonButton } from "@/components/ui/disabled-reason";
import { Icon } from "@/components/ui/icon";
import { getMe } from "@/data/auth";
import type { Workspace } from "@/data/auth/next-param";
import { getNotificationActivity } from "@/data/notifications";
import { getNavCounts } from "@/data/shell";
import { getMyPendingAppointments } from "@/data/specialist";
import { copyFor } from "@/lib/i18n/admin-locale";

import { BillzStatus, BillzStatusFallback } from "./billz-status";
import { shellCopy } from "./copy";
import { IssuesNavPill } from "./issues-badge";
import { NavLink } from "./nav-link";
import { NotificationDot } from "./notification-dot";
import { SidebarToggle } from "./sidebar-toggle";
import { NAV_ITEMS, SPECIALIST_NAV_ITEMS, type NavItem } from "./nav-items";

/**
 * The brand row: the wordmark with the collapse button at its right end. The collapsed rail swaps
 * the wordmark for the monogram by fading (CSS keyed on `<html data-sidebar>`) and stacks the
 * expand button under it; the row's height eases between the two. The drawer (`toggle` false) has
 * no button.
 */
function Brand({ badge, toggle = false }: { badge: ReactNode; toggle?: boolean }) {
  return (
    <div className="gd-brand">
      <div className="gd-rail-fade flex items-baseline gap-2.5 overflow-hidden px-3 pt-1 pr-10 whitespace-nowrap">
        <span className="font-serif text-title text-ink">Glow Derma</span>
        <span className="truncate text-overline text-ink-muted uppercase">{badge}</span>
      </div>
      <span
        aria-hidden="true"
        className="gd-brand-mono pointer-events-none absolute top-1 left-0 w-[52px] text-center font-serif text-title text-ink"
      ></span>
      {toggle && <SidebarToggle />}
    </div>
  );
}

/**
 * Count of work waiting for the admin (`nav-counts/`, one call per request);
 * streamed inside `<Suspense>` so it never blocks the shell. The pill sits at
 * the end of a fixed-height row whose label already takes the free width, so
 * its arrival does not shift the layout.
 */
async function NavCount({ kind }: { kind: NonNullable<NavItem["badge"]> }) {
  const counts = await getNavCounts();
  // Delivery issues follow the shell's 30 s poll (a client island).
  if (kind === "issues") return <IssuesNavPill initial={counts?.deliveryIssuesOpen ?? null} />;
  const count = counts
    ? kind === "orders"
      ? counts.ordersProcessing
      : counts.appointmentsPending
    : 0;
  if (count === 0) return null;
  const t = await copyFor(shellCopy);
  return (
    <>
      <CountPill className="gd-nav-count">{count}</CountPill>
      <span className="sr-only">{t.navCount[kind](count)}</span>
    </>
  );
}

/**
 * The unseen-notifications dot of the Notifications row: needs the staff id (the "seen" marker is
 * per member) and the latest activity marker, so it streams in like the count pills.
 */
async function NotificationsNavDot() {
  const [me, activity] = await Promise.all([getMe(), getNotificationActivity()]);
  return <NotificationDot staffId={me ? String(me.id) : undefined} activity={activity} />;
}

/** The specialist's own visits awaiting confirmation, on their Appointments row. */
async function SpecialistPendingCount() {
  const pending = await getMyPendingAppointments();
  if (!pending || pending.count === 0) return null;
  const t = await copyFor(shellCopy);
  return (
    <>
      <CountPill className="gd-nav-count">{pending.count}</CountPill>
      <span className="sr-only">{t.navCount.appointments(pending.count)}</span>
    </>
  );
}

/**
 * A manager-only item (Xodimlar, contract §2.16): streamed after `auth/me/`
 * answers, rendered only when the caller may manage staff.
 */
async function ManagerOnly({ children }: { children: ReactNode }) {
  const me = await getMe();
  if (!me || !(me.is_manager || me.is_superuser)) return null;
  return <>{children}</>;
}

/**
 * The sidebar (desktop aside and mobile drawer). The active item is a client concern
 * (`NavLink`, from the URL segments below the workspace layout), so this tree is the same on every
 * page and the shell is rendered once by `(panel)/layout.tsx` or `(specialist)/layout.tsx`. The
 * specialist workspace lists only its own pages: no AI teaser, manager-only items or Billz status.
 */
export async function SidebarContent({
  workspace,
  rail = false,
}: {
  workspace: Workspace;
  /** The desktop aside: it can collapse to an icon rail (the drawer is always expanded). */
  rail?: boolean;
}) {
  const t = await copyFor(shellCopy);
  if (workspace === "specialist") {
    return (
      <div className="flex h-full flex-col gap-5 px-3 py-5">
        <Brand badge={t.specialistBadge} toggle={rail} />
        <nav aria-label={t.specialistSections}>
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
            {SPECIALIST_NAV_ITEMS.map((item) => (
              <li key={item.section}>
                <NavLink
                  section={item.section}
                  href={item.href}
                  workspace="specialist"
                  label={t.specialistNav[item.section]}
                  rail={rail}
                >
                  <Icon
                    name={item.icon}
                    size={20}
                    className="shrink-0 text-ink-muted group-aria-[current=page]:text-gold-ink"
                  />
                  <span className="gd-rail-fade flex-1">{t.specialistNav[item.section]}</span>
                  {item.badge && (
                    <Suspense fallback={null}>
                      <SpecialistPendingCount />
                    </Suspense>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    );
  }
  return (
    <div className="flex h-full flex-col gap-5 px-3 py-5">
      <Brand badge="Admin" toggle={rail} />

      <nav aria-label={t.sections}>
        <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
          {NAV_ITEMS.map((item) => {
            const entry = (
              <li key={item.section}>
                <NavLink
                  section={item.section}
                  href={item.href}
                  label={t.nav[item.section]}
                  rail={rail}
                >
                  <Icon
                    name={item.icon}
                    size={20}
                    className="shrink-0 text-ink-muted group-aria-[current=page]:text-gold-ink"
                  />
                  <span className="gd-rail-fade flex-1">{t.nav[item.section]}</span>
                  {item.badge && (
                    <Suspense fallback={null}>
                      <NavCount kind={item.badge} />
                    </Suspense>
                  )}
                  {item.section === "notifications" && (
                    <Suspense fallback={null}>
                      <NotificationsNavDot />
                    </Suspense>
                  )}
                </NavLink>
              </li>
            );
            return item.managerOnly ? (
              <Suspense key={item.section} fallback={null}>
                <ManagerOnly>{entry}</ManagerOnly>
              </Suspense>
            ) : (
              entry
            );
          })}
          <li>
            {/* Not built yet: focusable, so keyboard and screen-reader users get the reason
                (described by it, tooltip on focus, hover and tap) like any disabled control. */}
            <DisabledReasonButton
              reason={t.ai.reason}
              className="gd-nav-link flex h-10 w-full cursor-not-allowed items-center gap-2.5 rounded-md px-3 text-left text-label text-ink-muted"
            >
              <Icon name="sparkles" size={20} className="shrink-0" />
              {/* One line in every language («AI-аналитика» used to break at its hyphen). */}
              <span className="gd-rail-fade min-w-0 flex-1 truncate whitespace-nowrap">
                {t.ai.label}
              </span>
              <span className="gd-rail-fade shrink-0 rounded-sm border border-line-strong px-1.5 py-0.5 text-[10px] leading-[14px] font-bold tracking-[0.06em] whitespace-nowrap">
                {t.ai.badge}
              </span>
            </DisabledReasonButton>
          </li>
        </ul>
      </nav>

      <div className="mt-auto flex flex-col gap-3">
        <Suspense fallback={<BillzStatusFallback />}>
          <BillzStatus />
        </Suspense>
      </div>
    </div>
  );
}
