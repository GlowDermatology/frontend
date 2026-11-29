"use client";

import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useToast } from "@/components/ui/toast";
import { saveHomeSection } from "@/data/home-sections.actions";
import { homeSectionKind, type HomeSection } from "@/domain/home-section";
import { useCopy } from "@/lib/i18n/admin-context";

import { runAction } from "../shared/action-client";
import { useIdempotencyKey } from "../shared/idempotency";
import { AddPick } from "./add-pick";
import { homeSectionsCopy } from "./copy";
import { PickList } from "./pick-list";
import { PickThumb } from "./pick-thumb";
import { useSectionDraft } from "./use-section-draft";

type Mode = "automatic" | "manual";

/**
 * One landing section (admin contract §2.21): «Avtomatik» shows what the shop's rule puts on the
 * website now; «Qo‘lda» edits the ordered picks, starting from that. «Saqlash» sends the picks
 * (or none: automatic again); the server's refusals, one per pick, are listed under the card.
 */
export function SectionCard({ section }: { section: HomeSection }) {
  const copy = useCopy(homeSectionsCopy);
  const text = copy.sections[section.key];
  const toast = useToast();
  const idempotency = useIdempotencyKey();
  const editor = useSectionDraft(section);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { draft } = editor;
  const kind = homeSectionKind(section.key);
  const headingId = `home-section-${section.key}`;

  const save = async () => {
    setSaving(true);
    setError(null);
    const result = idempotency.settle(
      await runAction((csrf) => saveHomeSection(section.key, editor.ids, idempotency.key, csrf)),
    );
    setSaving(false);
    if (!result.ok) {
      setError(result.fieldErrors?.ids ?? result.error);
      toast({ tone: "danger", title: copy.toast.failed, description: result.error });
      return;
    }
    toast({
      tone: "success",
      title: result.data.manual ? copy.toast.saved(text.title) : copy.toast.automatic(text.title),
    });
  };

  const change = (apply: () => void) => {
    apply();
    setError(null);
    idempotency.renew();
  };

  const blocked = !editor.changed
    ? copy.unchanged
    : draft.manual && draft.picks.length === 0
      ? copy.needsOne
      : null;
  const flagged = draft.manual && draft.picks.some((pick) => pick.issue !== null);

  return (
    <Card
      aria-labelledby={headingId}
      data-home-section={section.key}
      className="flex flex-col gap-4"
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id={headingId} className="m-0 text-heading text-ink">
            {text.title}
          </h2>
          <p className="m-0 text-body-sm text-ink-muted">{text.place}</p>
        </div>
        <Badge tone={section.manual ? "gold" : "neutral"}>
          {section.manual ? copy.badge.manual : copy.badge.automatic}
        </Badge>
      </header>

      {section.key === "spotlight" ? (
        <p
          className="m-0 flex items-start gap-1.5 text-body-sm text-ink-muted"
          data-spotlight-note=""
        >
          <Icon name="info" size={16} className="mt-px shrink-0" />
          {copy.page.spotlightNote}
        </p>
      ) : null}

      <SegmentedControl<Mode>
        label={copy.mode.label(text.title)}
        value={draft.manual ? "manual" : "automatic"}
        onChange={(mode) => change(() => editor.setManual(mode === "manual"))}
        options={[
          { value: "automatic", label: copy.mode.automatic },
          { value: "manual", label: copy.mode.manual },
        ]}
      />

      {draft.manual ? (
        <div className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-label font-semibold text-ink">{copy.listLabel(text.title)}</span>
            <span className="text-caption text-ink-muted tabular-nums" data-pick-count="">
              {copy.count(draft.picks.length, section.limit)}
            </span>
          </div>
          {draft.picks.length === 0 ? (
            <p className="m-0 text-body-sm text-ink-muted">{copy.emptyManual}</p>
          ) : (
            <PickList
              label={copy.listLabel(text.title)}
              picks={draft.picks}
              onMove={(from, to) => {
                const moved = editor.move(from, to);
                if (moved) change(() => undefined);
                return moved;
              }}
              onRemove={(id) => change(() => editor.remove(id))}
            />
          )}
          {flagged && (
            <p className="m-0 flex items-start gap-1.5 text-caption text-ink">
              <Icon name="alert-triangle" size={14} className="mt-0.5 shrink-0 text-warning" />
              {copy.issueNote}
            </p>
          )}
          {editor.full ? (
            <p className="m-0 text-caption text-ink-muted">{copy.full(section.limit)}</p>
          ) : (
            <AddPick
              kind={kind}
              options={section.automatic}
              picked={draft.picks}
              onAdd={(item) => change(() => editor.add(item))}
            />
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="m-0 text-body-sm text-ink">{text.rule}</p>
          <span className="text-overline text-ink-muted uppercase">{copy.automaticNow}</span>
          {section.automatic.length === 0 ? (
            <p className="m-0 text-body-sm text-ink-muted">{copy.automaticEmpty}</p>
          ) : (
            <ul
              className="m-0 flex list-none flex-wrap gap-2 p-0"
              aria-label={`${text.title}: ${copy.automaticNow}`}
              data-automatic-list=""
            >
              {section.automatic.slice(0, section.limit).map((item) =>
                kind === "products" ? (
                  // Product photos say enough; the name is the tooltip and the accessible text.
                  <li key={item.id} title={item.name}>
                    <PickThumb src={item.imageUrl} />
                    <span className="sr-only">{item.name}</span>
                  </li>
                ) : (
                  <li
                    key={item.id}
                    title={item.name}
                    className="flex max-w-[220px] items-center gap-2 rounded-full border border-line bg-surface py-1 pr-3 pl-1"
                  >
                    <PickThumb src={item.imageUrl} className="size-7 rounded-full" />
                    <span className="truncate text-body-sm text-ink">{item.name}</span>
                  </li>
                ),
              )}
            </ul>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="m-0 text-body-sm text-danger" data-section-error="">
          {error}
        </p>
      )}

      <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
        {editor.changed && (
          <Button variant="ghost" size="sm" onClick={() => change(editor.reset)} disabled={saving}>
            {copy.reset}
          </Button>
        )}
        <Button size="sm" busy={saving} disabledReason={blocked} onClick={() => void save()}>
          {saving ? copy.saving : copy.save}
        </Button>
      </footer>
    </Card>
  );
}
