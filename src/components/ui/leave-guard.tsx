"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { useCopy } from "@/lib/i18n/admin-context";

import { Button } from "./button";
import { kitCopy } from "./copy";
import { AlertDialog, AlertDialogCancel } from "./dialog";
import { GUARD_STATE_KEY, internalHref, shouldInterceptNavigation } from "./leave-guard-model";

export interface UnsavedGuardOptions {
  /**
   * Saves the form for the dialog's "Save and leave". Resolve `true` when saved (the guard then
   * lets the navigation go on), `false` when it failed (the dialog stays and says so).
   * Without it the dialog offers only "Stay" and "Leave without saving".
   */
  onSave?: () => Promise<boolean>;
}

interface Entry {
  dirty: boolean;
  onSave?: () => Promise<boolean>;
}

interface GuardRegistry {
  register: (id: string, entry: Entry | null) => void;
}

const LeaveGuardContext = createContext<GuardRegistry | null>(null);

/** What the dialog is asking about: a clicked link, or the browser's back button. */
type Pending = { kind: "link"; href: string } | { kind: "back" };

/**
 * Stops accidental loss of unsaved edits while any `useUnsavedGuard(true)` is mounted:
 * - a click on an in-app link opens a themed dialog (Stay / Leave without saving / Save and
 *   leave) instead of navigating;
 * - the browser's Back button is trapped with a sentinel history entry and opens the same dialog;
 * - closing or reloading the tab triggers the browser's own prompt (`beforeunload`); browsers
 *   show only their native text there, which is expected.
 * Everything is attached in effects, so a page hidden by `<Activity>` (cache components) detaches
 * its guard and re-attaches it when shown again. Mount once in a shell, inside the locale provider.
 */
export function LeaveGuardProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const t = useCopy(kitCopy).leaveGuard;
  const entries = useRef(new Map<string, Entry>());
  const [anyDirty, setAnyDirty] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  /** Set while we are leaving on purpose, so the traps let go of it. */
  const leaving = useRef(false);
  /** Set around a `history` call of ours whose `popstate` must be ignored. */
  const ignorePop = useRef(false);
  /** Whether our sentinel entry is on top of the history stack. */
  const sentinel = useRef(false);
  const [canSave, setCanSave] = useState(false);

  const register = useCallback((id: string, entry: Entry | null) => {
    if (entry) entries.current.set(id, entry);
    else entries.current.delete(id);
    const dirty = [...entries.current.values()].filter((e) => e.dirty);
    setAnyDirty(dirty.length > 0);
    setCanSave(dirty.length > 0 && dirty.every((e) => e.onSave));
  }, []);

  const [registry] = useState<GuardRegistry>(() => ({ register }));

  // (a) in-app links
  useEffect(() => {
    if (!anyDirty) return;
    const onClick = (event: MouseEvent) => {
      if (leaving.current || !(event.target instanceof Element)) return;
      const anchor = event.target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      const go = shouldInterceptNavigation(
        event,
        {
          href: anchor.href,
          target: anchor.target,
          download: anchor.hasAttribute("download"),
        },
        window.location.href,
      );
      if (!go) return;
      event.preventDefault();
      event.stopPropagation();
      setSaveFailed(false);
      setPending({ kind: "link", href: internalHref(anchor.href) });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [anyDirty]);

  // (b) the Back button: one sentinel entry above the real one, re-pushed after each Back.
  useEffect(() => {
    if (!anyDirty) return;
    window.history.pushState({ [GUARD_STATE_KEY]: true }, "", window.location.href);
    sentinel.current = true;
    const onPopState = () => {
      if (ignorePop.current) {
        ignorePop.current = false;
        return;
      }
      if (leaving.current) return;
      // We just stepped back onto the real entry: restore the sentinel and ask.
      window.history.pushState({ [GUARD_STATE_KEY]: true }, "", window.location.href);
      sentinel.current = true;
      setSaveFailed(false);
      setPending({ kind: "back" });
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      // Edits saved (or the guard removed) while staying on the page: drop our extra entry so
      // Back does not need two presses. After a navigation the top entry is no longer ours.
      const state: unknown = window.history.state;
      if (
        sentinel.current &&
        !leaving.current &&
        typeof state === "object" &&
        state !== null &&
        GUARD_STATE_KEY in state
      ) {
        ignorePop.current = true;
        window.history.back();
      }
      sentinel.current = false;
    };
  }, [anyDirty]);

  // (c) closing / reloading the tab
  useEffect(() => {
    if (!anyDirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (leaving.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [anyDirty]);

  const proceed = (target: Pending) => {
    leaving.current = true;
    setPending(null);
    if (target.kind === "link") {
      router.push(target.href as Route);
    } else {
      // Over the sentinel and the real entry, to the page before.
      ignorePop.current = false;
      window.history.go(-2);
    }
    // Pages that stay mounted (hidden) must guard again next time.
    window.setTimeout(() => {
      leaving.current = false;
    }, 1000);
  };

  const saveAndLeave = async () => {
    if (!pending) return;
    setSaving(true);
    setSaveFailed(false);
    let ok = true;
    for (const entry of [...entries.current.values()]) {
      if (!entry.dirty) continue;
      try {
        ok = (await entry.onSave?.()) ?? false;
      } catch {
        ok = false;
      }
      if (!ok) break;
    }
    setSaving(false);
    if (ok) proceed(pending);
    else setSaveFailed(true);
  };

  return (
    <LeaveGuardContext value={registry}>
      {children}
      <AlertDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open && !saving) setPending(null);
        }}
        title={t.title}
        description={t.description}
      >
        {saveFailed && (
          <p role="alert" className="m-0 text-body-sm text-danger">
            {t.saveFailed}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <AlertDialogCancel asChild>
            <Button variant="secondary" disabled={saving}>
              {t.stay}
            </Button>
          </AlertDialogCancel>
          <Button
            variant="danger"
            disabled={saving}
            onClick={() => {
              if (pending) proceed(pending);
            }}
          >
            {t.leave}
          </Button>
          {canSave && (
            <Button disabled={saving} onClick={() => void saveAndLeave()}>
              {saving ? t.saving : t.saveAndLeave}
            </Button>
          )}
        </div>
      </AlertDialog>
    </LeaveGuardContext>
  );
}

/**
 * Registers a form as "has unsaved changes" while `dirty` is true (see `LeaveGuardProvider`).
 * Without a provider it does nothing. Call it with the form's real dirty state; when the user
 * saves, `dirty` turns false and the guard lets go on its own.
 */
export function useUnsavedGuard(dirty: boolean, options?: UnsavedGuardOptions): void {
  const registry = use(LeaveGuardContext);
  const id = useId();
  const onSave = options?.onSave;
  useEffect(() => {
    if (!registry) return;
    registry.register(id, { dirty, onSave });
    return () => registry.register(id, null);
  }, [registry, id, dirty, onSave]);
}
