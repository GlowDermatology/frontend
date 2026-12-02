"use client";

import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
} from "react";

import type { DayAppointment } from "@/data/appointments";
import type { BookingMeta } from "@/domain/appointment";

import {
  DRAG_THRESHOLD_PX,
  LONG_PRESS_MS,
  canDragVisit,
  columnAt,
  dragVisitOf,
  evaluateDrop,
  minuteAt,
  type DragColumn,
  type DropTarget,
} from "./drag-model";
import type { TimeWindow } from "./layout";

/** A drag in progress (`drag`) or a valid drop waiting for the popover's answer (`confirm`). */
export interface DragSession {
  visit: DayAppointment;
  /** `null` while the pointer is outside the board. */
  target: DropTarget | null;
  phase: "drag" | "confirm";
}

export interface VisitDragOptions {
  workspace: "admin" | "specialist";
  /** Services per specialist (a move to another specialist keeps the visit's service). */
  meta: Pick<BookingMeta, "specialists">;
  /** The drop targets for a dragged visit, one per drawn column. */
  columnsFor: (visit: DayAppointment) => ReadonlyArray<DragColumn>;
  frame: TimeWindow;
  hourPx: number;
  /** The visit blocks' inset below their start line, px. */
  padPx: number;
  step: number;
  /** The grid body holding the `[data-drag-column]` elements. */
  rootRef: RefObject<HTMLElement | null>;
  /** The confirmed drop. */
  onMove: (visit: DayAppointment, target: DropTarget) => void;
}

interface Gesture {
  pointerId: number;
  pointerType: string;
  startX: number;
  startY: number;
  x: number;
  y: number;
  /** Pointer y minus the block's top at press time, px. */
  grab: number;
  element: HTMLElement;
  visit: DayAppointment;
  active: boolean;
  timer: number | null;
  raf: number | null;
  undo: Array<() => void>;
}

const EDGE_PX = 56;
const MAX_SCROLL_PX = 18;

/** The nearest ancestor that scrolls vertically, or `null` for the page itself. */
function verticalScroller(from: HTMLElement | null): HTMLElement | null {
  for (let node = from?.parentElement ?? null; node; node = node.parentElement) {
    const overflow = getComputedStyle(node).overflowY;
    if ((overflow === "auto" || overflow === "scroll") && node.scrollHeight > node.clientHeight) {
      return node;
    }
  }
  return null;
}

/** Scroll speed for a pointer `distance` px from an edge (faster nearer the edge). */
const speed = (distance: number) =>
  Math.ceil((MAX_SCROLL_PX * (EDGE_PX - Math.max(0, distance))) / EDGE_PX);

/**
 * Pointer-Events drag of a visit block (mouse, pen, touch). A press becomes a drag after
 * `DRAG_THRESHOLD_PX` of travel (mouse / pen) or after a still `LONG_PRESS_MS` rest (touch, so a
 * swipe still scrolls); a plain click is left alone. While dragging, the hook publishes the
 * snapped `DropTarget` for the grids' ghost and scrolls the board near its edges; Esc cancels. A
 * valid drop moves to the `confirm` phase, where the popover decides. All pointer state lives in
 * refs touched only in event handlers and effects.
 */
export function useVisitDrag(options: VisitDragOptions) {
  const [session, setSession] = useState<DragSession | null>(null);
  const optionsRef = useRef(options);
  const gesture = useRef<Gesture | null>(null);
  const suppressClick = useRef(false);
  const lastKey = useRef("");

  useEffect(() => {
    optionsRef.current = options;
  });

  const evaluate = (g: Gesture): DropTarget | null => {
    const o = optionsRef.current;
    const root = o.rootRef.current;
    if (!root) return null;
    const rects = [...root.querySelectorAll<HTMLElement>("[data-drag-column]")].map((el) => {
      const r = el.getBoundingClientRect();
      return { key: el.dataset.dragColumn ?? "", left: r.left, right: r.right, top: r.top };
    });
    const key = columnAt(rects, g.x, 24);
    const rect = rects.find((r) => r.key === key);
    const column = o.columnsFor(g.visit).find((c) => c.key === key);
    if (!rect || !column) return null;
    const minute = minuteAt(g.y - g.grab, rect.top, o.frame, o.hourPx, o.step, o.padPx);
    return evaluateDrop({
      visit: dragVisitOf(g.visit),
      column,
      minute,
      workspace: o.workspace,
      nowMs: Date.now(),
      meta: o.meta,
    });
  };

  const publish = (g: Gesture) => {
    const target = evaluate(g);
    const key = target
      ? `${target.columnKey}|${target.from}|${target.valid}|${target.reason}`
      : "outside";
    if (key === lastKey.current) return;
    lastKey.current = key;
    setSession({ visit: g.visit, target, phase: "drag" });
  };

  const finish = (g: Gesture) => {
    if (g.timer !== null) window.clearTimeout(g.timer);
    if (g.raf !== null) cancelAnimationFrame(g.raf);
    for (const undo of g.undo) undo();
    try {
      g.element.releasePointerCapture(g.pointerId);
    } catch {
      // The capture is already gone (the element left the DOM, the pointer ended).
    }
    if (gesture.current === g) gesture.current = null;
  };

  const abort = () => {
    const g = gesture.current;
    if (g) finish(g);
    lastKey.current = "";
    setSession(null);
  };

  const tick = (g: Gesture) => {
    if (gesture.current !== g || !g.active) return;
    const root = optionsRef.current.rootRef.current;
    const region = root?.closest<HTMLElement>('[role="region"]') ?? null;
    let moved = false;
    if (region) {
      const r = region.getBoundingClientRect();
      if (g.x < r.left + EDGE_PX) {
        region.scrollLeft -= speed(g.x - r.left);
        moved = true;
      } else if (g.x > r.right - EDGE_PX) {
        region.scrollLeft += speed(r.right - g.x);
        moved = true;
      }
    }
    const scroller = verticalScroller(region);
    const top = scroller ? scroller.getBoundingClientRect().top : 0;
    const bottom = scroller ? scroller.getBoundingClientRect().bottom : window.innerHeight;
    const by =
      g.y < top + EDGE_PX ? -speed(g.y - top) : g.y > bottom - EDGE_PX ? speed(bottom - g.y) : 0;
    if (by !== 0) {
      if (scroller) scroller.scrollTop += by;
      else window.scrollBy(0, by);
      moved = true;
    }
    if (moved) publish(g);
    g.raf = requestAnimationFrame(() => tick(g));
  };

  const activate = (g: Gesture) => {
    if (gesture.current !== g || g.active) return;
    g.active = true;
    if (g.timer !== null) window.clearTimeout(g.timer);
    g.timer = null;
    suppressClick.current = true;
    try {
      g.element.setPointerCapture(g.pointerId);
    } catch {
      // A pointer that already ended cannot be captured; the drag then ends with it.
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      abort();
    };
    window.addEventListener("keydown", onKey);
    g.undo.push(() => window.removeEventListener("keydown", onKey));
    if (g.pointerType === "touch") {
      // The long press happened before any scrolling started: keep the page from panning now.
      const stop = (event: TouchEvent) => event.preventDefault();
      window.addEventListener("touchmove", stop, { passive: false });
      g.undo.push(() => window.removeEventListener("touchmove", stop));
    }
    publish(g);
    g.raf = requestAnimationFrame(() => tick(g));
  };

  useEffect(
    () => () => {
      const g = gesture.current;
      if (!g) return;
      if (g.timer !== null) window.clearTimeout(g.timer);
      if (g.raf !== null) cancelAnimationFrame(g.raf);
      for (const undo of g.undo) undo();
    },
    [],
  );

  const bind = (visit: DayAppointment, onSelect: (id: string) => void) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      suppressClick.current = false;
      if (gesture.current || !event.isPrimary) return;
      if (event.pointerType === "mouse" && event.button !== 0) return;
      if (!canDragVisit(visit, optionsRef.current.workspace, Date.now())) return;
      const g: Gesture = {
        pointerId: event.pointerId,
        pointerType: event.pointerType,
        startX: event.clientX,
        startY: event.clientY,
        x: event.clientX,
        y: event.clientY,
        grab: event.clientY - event.currentTarget.getBoundingClientRect().top,
        element: event.currentTarget,
        visit,
        active: false,
        timer: null,
        raf: null,
        undo: [],
      };
      gesture.current = g;
      lastKey.current = "";
      if (g.pointerType === "touch") {
        g.timer = window.setTimeout(() => activate(g), LONG_PRESS_MS);
      }
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const g = gesture.current;
      if (!g || event.pointerId !== g.pointerId) return;
      g.x = event.clientX;
      g.y = event.clientY;
      if (g.active) {
        publish(g);
        return;
      }
      if (Math.hypot(g.x - g.startX, g.y - g.startY) < DRAG_THRESHOLD_PX) return;
      // A finger that moves before the long press is a scroll, not a drag.
      if (g.pointerType === "touch") finish(g);
      else activate(g);
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      const g = gesture.current;
      if (!g || event.pointerId !== g.pointerId) return;
      g.x = event.clientX;
      g.y = event.clientY;
      if (!g.active) {
        finish(g);
        return;
      }
      const target = evaluate(g);
      finish(g);
      lastKey.current = "";
      window.setTimeout(() => {
        suppressClick.current = false;
      }, 50);
      // An invalid drop is disabled and the original position is a no-op: both just snap back.
      setSession(target?.valid ? { visit: g.visit, target, phase: "confirm" } : null);
    },
    onPointerCancel: (event: PointerEvent<HTMLElement>) => {
      const g = gesture.current;
      if (g && event.pointerId === g.pointerId) abort();
    },
    onContextMenu: (event: MouseEvent<HTMLElement>) => {
      // A touch long press would open the browser's menu over the lifted visit.
      if (gesture.current?.pointerType === "touch") event.preventDefault();
    },
    onClick: () => {
      if (suppressClick.current) {
        suppressClick.current = false;
        return;
      }
      onSelect(visit.id);
    },
  });

  const cancel = () => {
    const id = session?.visit.id;
    setSession(null);
    if (id) {
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>(`[data-appointment-id="${id}"]`)?.focus(),
      );
    }
  };

  const confirm = () => {
    if (!session || session.phase !== "confirm" || !session.target) return;
    const { visit, target } = session;
    setSession(null);
    optionsRef.current.onMove(visit, target);
  };

  return { session, bind, confirm, cancel };
}
