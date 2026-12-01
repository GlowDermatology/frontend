"use client";

import type { Route } from "next";
import Link from "next/link";
import { useSelectedLayoutSegments } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";

import { Tooltip } from "@/components/ui/tooltip";
import type { Workspace } from "@/data/auth/next-param";
import { cn } from "@/lib/cn";
import { useLocalStore } from "@/lib/storage/local-store";

import { sectionFromSegments, type AdminSection, type SpecialistSection } from "./nav-items";
import { sidebarStore } from "./sidebar-store";

const itemClass =
  "gd-nav-link group relative flex h-10 items-center gap-3 rounded-md px-3 text-label text-ink no-underline transition-colors duration-150 hover:bg-gold-soft";

/**
 * A sidebar link that knows whether it is the current section. The shell lives in the
 * `(panel)` / `(specialist)` layouts, which persist across navigations, so the active item comes
 * from the segments below that layout (`useSelectedLayoutSegments`) instead of a prop each page passed.
 * Its children (icon, label, the streamed count pill) are rendered on the server; the icon picks
 * up the active colour through `group-aria-[current=page]:`.
 *
 * In the desktop aside (`rail`) a collapsed sidebar shows only the icons (CSS, keyed on
 * `<html data-sidebar>`); the link then carries a tooltip with its label and live count (read from
 * the `.gd-nav-count` pill when the tooltip opens). The label stays in the DOM, so the accessible
 * name never changes.
 */
export function NavLink({
  section,
  href,
  workspace = "admin",
  label,
  rail = false,
  children,
}: {
  section: AdminSection | SpecialistSection;
  href: Route;
  workspace?: Workspace;
  /** The visible label, for the collapsed rail's tooltip. */
  label: string;
  /** The link sits in the desktop aside (it can collapse to a rail). */
  rail?: boolean;
  children: ReactNode;
}) {
  const active = sectionFromSegments(useSelectedLayoutSegments(), workspace) === section;
  const collapsed = useLocalStore(sidebarStore) === "collapsed";
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState("");
  const ref = useRef<HTMLAnchorElement>(null);

  const link = (
    <Link
      ref={ref}
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(itemClass, active ? "bg-gold-soft font-bold" : "font-semibold")}
    >
      {children}
    </Link>
  );
  if (!rail) return link;
  return (
    <Tooltip
      side="right"
      open={collapsed && open}
      onOpenChange={(next) => {
        if (next) setCount(ref.current?.querySelector(".gd-nav-count")?.textContent?.trim() ?? "");
        setOpen(next);
      }}
      content={count ? `${label} · ${count}` : label}
    >
      {link}
    </Tooltip>
  );
}
