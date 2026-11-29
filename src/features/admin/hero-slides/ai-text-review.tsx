"use client";

import { useId } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import type { AssistantKeyNote } from "@/domain/assistant";
import { isHeroBenefitIcon } from "@/domain/hero";
import { HERO_LANGUAGES, type HeroLanguage } from "@/domain/hero-admin";
import {
  HERO_TEXT_PARTS,
  heroIconKey,
  heroKeyValue,
  heroTextKey,
  type HeroTextPart,
} from "@/domain/hero-ai";
import { BenefitIcon } from "@/features/shop/home/hero/benefit-icon";
import { cn } from "@/lib/cn";
import { useCopy } from "@/lib/i18n/admin-context";

import { assistantCopy } from "../products/assistant/copy";
import { warningTexts } from "../products/assistant/review";
import { heroSlidesCopy, type HeroSlidesCopy } from "./copy";
import type { HeroTextAi } from "./use-hero-text-ai";

/** A key that came back without a suggestion, in the admin's words; never a raw code. */
export function heroNoteText(t: HeroSlidesCopy["ai"]["text"]["notes"], note: AssistantKeyNote) {
  if (note.kind === "unchanged") return t.unchanged;
  if (note.kind === "skipped") return t.skipped;
  if (note.reason === "too_long") return t.tooLong;
  if (note.reason === "unsupported_number") return t.unsupportedNumber;
  if (note.reason === "unsupported_spf") return t.unsupportedSpf;
  if (note.reason === "unknown_icon") return t.unknownIcon;
  if (note.reason === "wrong_language") return t.wrongLanguage;
  if (note.reason === "duplicate") return t.duplicate;
  return t.rejected;
}

const rowClass =
  "grid gap-x-3 gap-y-1.5 border-t border-line py-3 first:border-t-0 sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto]";
const valueClass = "m-0 min-w-0 text-body-sm break-words";

/**
 * The review of the AI's texts (admin contract §2.22): per language and part, the suggestion beside
 * what the form holds now, its warnings, and a checkbox. Nothing is pre-selected over a text the
 * person already wrote, nor a claim the product data does not make; keys the AI did not answer say
 * why. «Qo‘llash» writes the ticked ones into the unsaved form. One part or one language can be
 * written again; the rest of the review stays as it is.
 */
export function AiTextReview({ ai }: { ai: HeroTextAi }) {
  const copy = useCopy(heroSlidesCopy);
  const t = copy.ai.text;
  const r = t.review;
  const assistant = useCopy(assistantCopy);
  const idBase = useId();
  const count = [...ai.chosen].filter((key) => key in ai.entries).length;
  const hasSuggestions = Object.keys(ai.entries).length > 0;

  const valueOf = (key: string, icon: boolean, text: string) =>
    icon ? (
      isHeroBenefitIcon(text) ? (
        <span className="inline-flex items-center gap-2 text-ink">
          <BenefitIcon name={text} />
          {copy.benefits.icons[text]}
        </span>
      ) : (
        <span className="text-ink-muted italic">{r.empty}</span>
      )
    ) : text ? (
      text
    ) : (
      <span className="text-ink-muted italic">{r.empty}</span>
    );

  const row = (
    key: string,
    label: string,
    lang: HeroLanguage | undefined,
    again: (() => void) | null,
  ) => {
    const entry = ai.entries[key];
    const note = ai.notes[key];
    if (!entry && !note) return null;
    const icon = lang === undefined;
    const current = heroKeyValue(ai.values, key).trim();
    const checkId = `${idBase}-${key}`;
    const warnings = entry ? warningTexts(assistant, entry.suggestion.warnings) : [];
    const claim = entry?.suggestion.warnings.includes("unsupported_claim") ?? false;
    return (
      <li key={key} className={rowClass} data-ai-key={key}>
        <div className="flex items-start gap-2">
          {entry ? (
            <input
              id={checkId}
              type="checkbox"
              checked={ai.chosen.has(key)}
              disabled={ai.running}
              onChange={(event) => ai.toggle(key, event.target.checked)}
              aria-label={r.choose(label)}
              aria-describedby={`${checkId}-notes`}
              className="mt-0.5 size-4 shrink-0 accent-gold-ink"
            />
          ) : (
            <span aria-hidden="true" className="size-4 shrink-0" />
          )}
          <label
            htmlFor={entry ? checkId : undefined}
            className="min-w-0 text-label break-words text-ink"
          >
            {label}
          </label>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          {entry ? (
            <p
              className={cn(valueClass, "font-semibold text-ink")}
              lang={lang}
              data-ai-suggested=""
            >
              <span className="sr-only">{r.suggested}: </span>
              {valueOf(key, icon, entry.suggestion.suggested)}
            </p>
          ) : null}
          <p className={cn(valueClass, "text-ink-muted")} lang={lang}>
            {r.current}: {valueOf(key, icon, current)}
          </p>
          <div id={`${checkId}-notes`} className="flex flex-col gap-1">
            {warnings.map((warning) => (
              <p
                key={warning}
                className="m-0 flex items-start gap-1.5 text-caption font-semibold text-ink"
                data-ai-warning=""
              >
                <Icon name="alert-triangle" size={14} className="mt-px shrink-0 text-warning" />
                {warning}
              </p>
            ))}
            {claim ? <p className="m-0 text-caption text-ink-muted">{r.claim}</p> : null}
            {entry && current && !claim ? (
              <p className="m-0 text-caption text-ink-muted">{r.overwrite}</p>
            ) : null}
            {!entry && note ? (
              <p className="m-0 flex items-start gap-1.5 text-caption text-ink" data-ai-note="">
                <Icon name="info" size={14} className="mt-px shrink-0 text-ink-muted" />
                <span>
                  {heroNoteText(t.notes, note)}
                  {note.kind === "skipped" && note.reason ? (
                    <span lang="en" className="text-ink-muted">{` (${note.reason})`}</span>
                  ) : null}
                </span>
              </p>
            ) : null}
          </div>
        </div>
        {again ? (
          <Button
            variant="ghost"
            size="sm"
            aria-label={r.againPart(label)}
            disabledReason={ai.running && r.working}
            onClick={again}
            className="justify-self-start sm:justify-self-end"
          >
            <Icon name="refresh" size={14} />
            {r.again}
          </Button>
        ) : null}
      </li>
    );
  };

  const sections = HERO_LANGUAGES.map((language) => {
    const name = copy.languages.names[language];
    const rows = HERO_TEXT_PARTS.map((part: HeroTextPart) =>
      row(heroTextKey(language, part), t.parts[part], language, () =>
        ai.start({ languages: [language], parts: [part] }),
      ),
    ).filter(Boolean);
    if (rows.length === 0) return null;
    return (
      <section
        key={language}
        aria-labelledby={`${idBase}-${language}`}
        data-ai-language={language}
        className="flex flex-col"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-surface px-3 py-2">
          <h3 id={`${idBase}-${language}`} className="m-0 text-label text-ink">
            {name}
          </h3>
          <Button
            variant="ghost"
            size="sm"
            disabledReason={ai.running && r.working}
            onClick={() => ai.start({ languages: [language] })}
          >
            <Icon name="refresh" size={14} />
            {r.againLanguage(name)}
          </Button>
        </div>
        <ul className="m-0 flex list-none flex-col p-0 px-1">{rows}</ul>
      </section>
    );
  });

  const icons = [1, 2, 3]
    .map((benefit) => row(heroIconKey(benefit), r.icon(benefit), undefined, null))
    .filter(Boolean);

  return (
    <Dialog
      open={ai.reviewing}
      onOpenChange={(open) => {
        if (!open) ai.closeReview();
      }}
      title={r.title}
      description={r.lead}
      className="top-6 max-h-[calc(100dvh_-_48px)] w-[calc(100%-24px)] max-w-[860px] sm:w-[calc(100%-48px)]"
    >
      <div className="flex flex-col gap-4" data-ai-text-review={ai.running ? "running" : "ready"}>
        <p role="status" aria-live="polite" className={cn("m-0", !ai.running && "sr-only")}>
          {ai.running ? (
            <span className="flex items-center gap-2 text-body-sm font-semibold text-ink">
              <span
                aria-hidden="true"
                className="size-4 animate-spin rounded-full border-2 border-gold-ink border-t-transparent motion-reduce:animate-none"
              />
              {r.working}
            </span>
          ) : null}
        </p>
        {ai.error ? (
          <p
            role="alert"
            className="m-0 rounded-md bg-danger-soft px-3 py-2.5 text-body-sm text-ink"
          >
            {ai.error}
          </p>
        ) : null}
        {sections}
        {icons.length > 0 ? (
          <section aria-labelledby={`${idBase}-icons`} className="flex flex-col">
            <h3
              id={`${idBase}-icons`}
              className="m-0 rounded-md bg-surface px-3 py-2 text-label text-ink"
            >
              {r.icons}
            </h3>
            <ul className="m-0 flex list-none flex-col p-0 px-1">{icons}</ul>
          </section>
        ) : null}
        {!hasSuggestions ? <p className="m-0 text-body-sm text-ink-muted">{r.nothing}</p> : null}
        <div className="sticky -bottom-6 -mx-6 -mb-6 flex flex-wrap items-center justify-end gap-2 border-t border-line bg-surface-raised px-6 py-3">
          <span className="mr-auto text-body-sm text-ink-muted tabular-nums" data-ai-selected="">
            {r.selected(count)}
          </span>
          <Button variant="ghost" onClick={() => void ai.dismiss()}>
            {r.cancel}
          </Button>
          <Button
            disabledReason={ai.running ? r.working : count === 0 && r.none}
            onClick={() => void ai.apply()}
          >
            <Icon name="check" size={18} />
            {r.apply}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
