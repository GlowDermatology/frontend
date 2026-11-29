"use client";

import type { Route } from "next";
import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button, buttonStyles, IconButton } from "@/components/ui/button";
import { AlertDialog, AlertDialogCancel } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { ActionMenu, type ActionMenuItem } from "@/components/ui/menu";
import { ScrollRegion } from "@/components/ui/scroll-region";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useToast } from "@/components/ui/toast";
import {
  deleteHeroSlide,
  reorderHeroSlides,
  transitionHeroSlide,
} from "@/data/hero-slides.actions";
import {
  heroSlideBadges,
  heroSlideName,
  type AdminHeroSlide,
  type HeroSlideAction,
} from "@/domain/hero-admin";
import type { AdminFormatter } from "@/lib/format";
import { useCopy } from "@/lib/i18n/admin-context";
import { useFormat } from "@/lib/i18n/admin-hooks";

import { runAction } from "../shared/action-client";
import { newIdempotencyKey, useIdempotencyKey } from "../shared/idempotency";
import { PageHeader } from "../shared/page-header";
import { ReorderButtons } from "../shared/reorder-buttons";
import { useRowDrag } from "../shared/row-drag";
import { upsertRow, useOrderedList } from "../shared/use-ordered-list";
import { heroSlidesCopy, type HeroSlidesCopy } from "./copy";
import { NewSlideDialog } from "./new-slide-dialog";
import { SlideEditor, type SlideEditorAi } from "./slide-editor";
import { STATE_TONE } from "./slide-state";

type Tab = "working" | "archive";

const idOf = (slide: AdminHeroSlide) => slide.id;

/** 80×64 (5:4) in every state: the draft's picture, else a placeholder, so rows never shift. */
function SlideThumb({ slide, label }: { slide: AdminHeroSlide; label: string }) {
  const src = slide.draft.image?.src ?? null;
  return (
    <span className="relative flex aspect-[5/4] w-20 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-surface text-ink-muted">
      {src ? (
        <Image src={src} alt="" fill sizes="80px" className="object-cover" />
      ) : (
        <>
          <Icon name="image" size={18} />
          <span className="sr-only">{label}</span>
        </>
      )}
    </span>
  );
}

/** "24-okt, 09:00 → …" (Tashkent), or «Doimiy» without a window. */
function windowLabel(
  slide: Pick<AdminHeroSlide, "startsAt" | "endsAt">,
  t: HeroSlidesCopy["list"],
  fmt: AdminFormatter,
): string {
  if (!slide.startsAt && !slide.endsAt) return t.always;
  const from = slide.startsAt ? fmt.dateTimeShort(slide.startsAt) : "…";
  const to = slide.endsAt ? fmt.dateTimeShort(slide.endsAt) : "…";
  return `${from} → ${to}`;
}

/**
 * «Karusel slaydlari»: the working list in the carousel's order (drag a row or use the arrows; `PUT
 * hero-slides/order/` with the exact id set) and the archive. Each row publishes, unpublishes, discards,
 * archives, restores or deletes its slide; «Yangi slayd» creates a draft and opens the editor. Local
 * state mirrors the server's answers so the demo works without persistence; a newer server list (the
 * refresh after a write) replaces it, and the open editor keeps its unsaved text through that.
 */
export function HeroSlidesView({
  slides,
  archived,
  homeHref,
  siteHref,
  ai,
}: {
  slides: AdminHeroSlide[];
  archived: AdminHeroSlide[];
  homeHref: Route;
  siteHref: Route;
  /** What the AI may do in the editor (the assistant's and the scenes' switches). */
  ai: SlideEditorAi;
}) {
  const copy = useCopy(heroSlidesCopy);
  const t = copy.list;
  const fmt = useFormat();
  const toast = useToast();
  const { items, move, apply, announcement } = useOrderedList(slides, {
    keyOf: idOf,
    label: (slide) => `«${heroSlideName(slide)}»`,
    send: (ids) => runAction((csrf) => reorderHeroSlides(ids, newIdempotencyKey(), csrf)),
    onError: (message) =>
      toast({ tone: "danger", title: copy.toast.orderFailed, description: message }),
  });
  const { rowProps } = useRowDrag(move);
  // The archive follows the server's list; local changes are kept until a newer one arrives.
  const [archiveSource, setArchiveSource] = useState(archived);
  const [archive, setArchive] = useState(archived);
  if (archived !== archiveSource) {
    setArchiveSource(archived);
    setArchive(archived);
  }
  const [tab, setTab] = useState<Tab>("working");
  const [creating, setCreating] = useState(false);
  const [createInstance, setCreateInstance] = useState(0);
  const [editing, setEditing] = useState<{ id: string; instance: number } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<AdminHeroSlide | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [discarding, setDiscarding] = useState<AdminHeroSlide | null>(null);
  const inFlight = useRef(false);
  const deleted = useRef(false);
  /** The open editor was opened by «Yangi slayd», not by a row's button. */
  const created = useRef(false);
  const addButton = useRef<HTMLButtonElement>(null);
  const actionKey = useIdempotencyKey();
  const deleteKey = useIdempotencyKey();

  /** A slide as the server has it now, into the list it belongs to. */
  const absorb = (slide: AdminHeroSlide) => {
    if (slide.status === "archived") {
      apply((rows) => rows.filter((row) => row.id !== slide.id));
      setArchive((rows) => [slide, ...rows.filter((row) => row.id !== slide.id)]);
    } else {
      setArchive((rows) => rows.filter((row) => row.id !== slide.id));
      apply((rows) => upsertRow(rows, slide, idOf));
    }
  };

  const DONE: Record<HeroSlideAction, string> = {
    publish: copy.toast.published,
    unpublish: copy.toast.unpublished,
    discard: copy.toast.discarded,
    archive: copy.toast.archived,
    restore: copy.toast.restored,
  };

  const run = async (slide: AdminHeroSlide, action: HeroSlideAction): Promise<boolean> => {
    // Synchronous guard: a double click must not send the transition twice.
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusyId(slide.id);
    const result = actionKey.settle(
      await runAction((csrf) => transitionHeroSlide(slide.id, action, actionKey.key, csrf)),
    );
    inFlight.current = false;
    setBusyId(null);
    if (!result.ok) {
      // A row has no fields: the refusals (no picture, no headline) are read out in the toast.
      const reasons = Object.values(result.fieldErrors ?? {});
      toast({
        tone: "danger",
        title: action === "publish" ? copy.toast.notPublished : copy.toast.failed,
        description: reasons.length > 0 ? reasons.join(" ") : result.error,
      });
      return false;
    }
    absorb(result.data);
    toast({ tone: "success", title: DONE[action], description: heroSlideName(result.data) });
    return true;
  };

  const confirmDelete = async () => {
    if (!deleting || inFlight.current) return;
    inFlight.current = true;
    setDeleteBusy(true);
    setDeleteError(null);
    const result = deleteKey.settle(
      await runAction((csrf) => deleteHeroSlide(deleting.id, deleteKey.key, csrf)),
    );
    inFlight.current = false;
    setDeleteBusy(false);
    if (!result.ok) {
      setDeleteError(result.error);
      toast({ tone: "danger", title: copy.toast.failed, description: result.error });
      return;
    }
    deleted.current = true;
    const { id } = deleting;
    apply((rows) => rows.filter((row) => row.id !== id));
    setArchive((rows) => rows.filter((row) => row.id !== id));
    setDeleting(null);
    toast({ tone: "success", title: copy.toast.deleted, description: heroSlideName(deleting) });
  };

  const openEditor = (id: string) =>
    setEditing((current) => ({ id, instance: (current?.instance ?? 0) + 1 }));

  const askDelete = (slide: AdminHeroSlide) => {
    setDeleteError(null);
    setDeleting(slide);
  };

  const menuItems = (slide: AdminHeroSlide): ActionMenuItem[] => {
    const published = slide.status === "published";
    return [
      ...(!published || slide.hasChanges
        ? [
            {
              key: "publish",
              label: published ? copy.actions.publishChanges : copy.actions.publish,
              onSelect: () => void run(slide, "publish"),
            },
          ]
        : []),
      ...(published
        ? [
            {
              key: "unpublish",
              label: copy.actions.unpublish,
              onSelect: () => void run(slide, "unpublish"),
            },
          ]
        : []),
      ...(published && slide.hasChanges
        ? [
            {
              key: "discard",
              label: copy.actions.discard,
              onSelect: () => setDiscarding(slide),
            },
          ]
        : []),
      { key: "archive", label: copy.actions.archive, onSelect: () => void run(slide, "archive") },
      {
        key: "delete",
        label: copy.actions.remove,
        onSelect: () => askDelete(slide),
        disabledReason: published && copy.actions.removePublished,
      },
    ];
  };

  const editingSlide = editing ? (items.find((slide) => slide.id === editing.id) ?? null) : null;
  const rows = tab === "working" ? items : archive;

  const slideCell = (slide: AdminHeroSlide) => {
    const headline = slide.draft.headline.uz.trim();
    return (
      <span className="flex min-w-0 items-center gap-3">
        <SlideThumb slide={slide} label={t.noPicture} />
        <span className="flex max-w-[320px] min-w-0 flex-col gap-0.5">
          <span
            lang="uz"
            className={headline ? "font-bold break-words text-ink" : "text-ink-muted italic"}
          >
            {headline || t.noHeadline}
          </span>
          <span className="truncate text-[12px] text-ink-muted">{slide.product.name}</span>
        </span>
      </span>
    );
  };

  const statusCell = (slide: AdminHeroSlide) => (
    <span className="flex flex-col items-start gap-1">
      {heroSlideBadges(slide).map((badge, index) => (
        <Badge key={badge} tone={STATE_TONE[badge]} dot={index === 0}>
          {copy.state[badge]}
        </Badge>
      ))}
      {slide.showing ? <span className="text-[12px] text-ink-muted">{t.showing}</span> : null}
    </span>
  );

  const editedCell = (slide: AdminHeroSlide) => (
    <span className="flex flex-col">
      <span className="whitespace-nowrap tabular-nums">{fmt.dateTimeShort(slide.updatedAt)}</span>
      {slide.updatedBy ? (
        <span className="max-w-[180px] truncate text-[12px] text-ink-muted">
          {t.by(slide.updatedBy)}
        </span>
      ) : null}
    </span>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={copy.page.eyebrow(fmt.number(items.length))}
        title={copy.page.title}
        actions={
          <>
            <Link href={homeHref} className={buttonStyles({ variant: "outline", size: "sm" })}>
              <Icon name="chevron-left" size={16} />
              {copy.page.back}
            </Link>
            <a
              href={siteHref}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonStyles({ variant: "outline", size: "sm" })}
            >
              <Icon name="globe" size={16} />
              {copy.page.open}
            </a>
            <button
              type="button"
              ref={addButton}
              onClick={() => {
                setCreateInstance((current) => current + 1);
                setCreating(true);
              }}
              className={buttonStyles()}
            >
              <Icon name="plus" size={18} />
              {copy.page.add}
            </button>
          </>
        }
      />
      <p className="m-0 max-w-[760px] text-body text-ink-muted">{copy.page.lead}</p>

      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>

      <section
        aria-label={t.region}
        data-hero-slides={tab}
        className="overflow-hidden rounded-lg bg-surface-raised shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <SegmentedControl<Tab>
            label={copy.tabs.label}
            value={tab}
            onChange={setTab}
            options={[
              { value: "working", label: copy.tabs.working(fmt.number(items.length)) },
              { value: "archive", label: copy.tabs.archive(fmt.number(archive.length)) },
            ]}
          />
          {tab === "working" && items.length > 1 ? (
            <span className="text-caption font-normal text-ink-muted">{t.orderHint}</span>
          ) : null}
        </div>

        {rows.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-gold-soft text-gold-ink">
              <Icon name="image" size={22} />
            </span>
            <p className="m-0 text-subheading text-ink">
              {tab === "working" ? t.emptyTitle : t.archiveEmptyTitle}
            </p>
            <p className="m-0 max-w-[520px] text-body-sm text-ink-muted">
              {tab === "working" ? t.emptyLead : t.archiveEmptyLead}
            </p>
            {tab === "working" ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setCreateInstance((current) => current + 1);
                  setCreating(true);
                }}
              >
                <Icon name="plus" size={18} />
                {copy.page.add}
              </Button>
            ) : null}
          </div>
        ) : tab === "working" ? (
          <ScrollRegion label={t.table}>
            <table className="data-table min-w-[920px]">
              <thead>
                <tr>
                  <th scope="col">{t.order}</th>
                  <th scope="col">{t.slide}</th>
                  <th scope="col">{t.status}</th>
                  <th scope="col">{t.window}</th>
                  <th scope="col">{t.edited}</th>
                  <th scope="col">
                    <span className="sr-only">{t.actions}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((slide, index) => {
                  const name = heroSlideName(slide);
                  return (
                    <tr key={slide.id} data-slide={slide.id} {...rowProps(index)}>
                      <td>
                        <span className="inline-flex items-center gap-1">
                          <Icon name="grip" size={16} className="text-ink-muted" />
                          <ReorderButtons
                            subject={name}
                            index={index}
                            count={items.length}
                            onMove={move}
                          />
                        </span>
                      </td>
                      <td>{slideCell(slide)}</td>
                      <td>{statusCell(slide)}</td>
                      <td className="whitespace-nowrap tabular-nums">
                        {windowLabel(slide, t, fmt)}
                      </td>
                      <td>{editedCell(slide)}</td>
                      <td>
                        <span className="flex justify-end gap-0.5">
                          <IconButton
                            size="sm"
                            aria-label={copy.actions.edit(name)}
                            onClick={() => {
                              created.current = false;
                              openEditor(slide.id);
                            }}
                          >
                            <Icon name="pencil" size={18} />
                          </IconButton>
                          <ActionMenu
                            label={copy.actions.menu(name)}
                            busy={busyId === slide.id}
                            triggerClassName="inline-flex size-9 items-center justify-center rounded-md text-ink-muted transition-colors duration-150 hover:bg-gold-soft hover:text-ink"
                            trigger={
                              <>
                                <span className="sr-only">{copy.actions.menu(name)}</span>
                                <Icon name="more" size={18} />
                              </>
                            }
                            items={menuItems(slide)}
                          />
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </ScrollRegion>
        ) : (
          <ScrollRegion label={t.archiveTable}>
            <table className="data-table min-w-[760px]">
              <thead>
                <tr>
                  <th scope="col">{t.slide}</th>
                  <th scope="col">{t.status}</th>
                  <th scope="col">{t.edited}</th>
                  <th scope="col">
                    <span className="sr-only">{t.actions}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {archive.map((slide) => {
                  const name = heroSlideName(slide);
                  return (
                    <tr key={slide.id} data-slide={slide.id}>
                      <td>{slideCell(slide)}</td>
                      <td>{statusCell(slide)}</td>
                      <td>{editedCell(slide)}</td>
                      <td>
                        <span className="flex justify-end gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            aria-label={copy.actions.restoreNamed(name)}
                            busy={busyId === slide.id}
                            onClick={() => void run(slide, "restore")}
                          >
                            <Icon name="refresh" size={16} />
                            {copy.actions.restore}
                          </Button>
                          <IconButton
                            size="sm"
                            aria-label={copy.actions.removeNamed(name)}
                            onClick={() => askDelete(slide)}
                            className="hover:text-danger"
                          >
                            <Icon name="trash" size={18} />
                          </IconButton>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </ScrollRegion>
        )}
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3 text-caption font-normal text-ink-muted">
          <Icon name="info" size={14} className="shrink-0" />
          <span className="min-w-0 flex-1">{t.footer}</span>
        </div>
      </section>

      <NewSlideDialog
        key={createInstance}
        open={creating}
        onOpenChange={setCreating}
        onCreated={(slide) => {
          absorb(slide);
          setTab("working");
          setCreating(false);
          created.current = true;
          openEditor(slide.id);
        }}
      />

      {editing && editingSlide ? (
        <SlideEditor
          key={`${editing.id}:${editing.instance}`}
          slide={editingSlide}
          ai={ai}
          onSlide={absorb}
          onClose={() => setEditing(null)}
          onCloseAutoFocus={(event) => {
            // Opened from «Yangi slayd» (its dialog is gone): focus goes to the button that began it.
            if (!created.current) return;
            created.current = false;
            event.preventDefault();
            addButton.current?.focus();
          }}
        />
      ) : null}

      <AlertDialog
        open={discarding !== null}
        onOpenChange={(open) => {
          if (!open && busyId === null) setDiscarding(null);
        }}
        title={copy.discard.title}
        description={<p className="m-0 text-[14px] leading-5 text-ink">{copy.discard.lead}</p>}
      >
        <div className="mt-1.5 flex flex-wrap justify-end gap-2">
          <AlertDialogCancel asChild>
            <Button variant="outline" disabledReason={busyId !== null && copy.discard.cancelBusy}>
              {copy.discard.cancel}
            </Button>
          </AlertDialogCancel>
          <Button
            variant="destructive"
            busy={busyId !== null}
            onClick={async () => {
              if (discarding && (await run(discarding, "discard"))) setDiscarding(null);
            }}
          >
            {busyId !== null ? copy.discard.busy : copy.discard.confirm}
          </Button>
        </div>
      </AlertDialog>

      <AlertDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (deleteBusy) return;
          if (!open) setDeleting(null);
        }}
        onCloseAutoFocus={(event) => {
          if (deleted.current) {
            event.preventDefault();
            deleted.current = false;
            addButton.current?.focus();
          }
        }}
        title={deleting ? copy.remove.title(heroSlideName(deleting)) : ""}
        description={<p className="m-0 text-[14px] leading-5 text-ink">{copy.remove.lead}</p>}
      >
        {deleteError && (
          <p
            role="alert"
            className="m-0 flex items-start gap-1.5 text-body-sm font-semibold text-ink"
          >
            <Icon name="alert-circle" size={16} className="mt-px shrink-0 text-danger" />
            {deleteError}
          </p>
        )}
        <div className="mt-1.5 flex flex-wrap justify-end gap-2">
          <AlertDialogCancel asChild>
            <Button variant="outline" disabledReason={deleteBusy && copy.remove.cancelBusy}>
              {copy.remove.cancel}
            </Button>
          </AlertDialogCancel>
          <Button variant="destructive" onClick={confirmDelete} busy={deleteBusy}>
            {deleteBusy ? copy.remove.busy : copy.remove.confirm}
          </Button>
        </div>
      </AlertDialog>
    </div>
  );
}
