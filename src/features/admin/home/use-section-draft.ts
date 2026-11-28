"use client";

import { useState } from "react";

import { moveItem } from "@/domain/category";
import {
  draftChanged,
  draftIds,
  savedSignature,
  startingPicks,
  type HomeSection,
  type HomeSectionItem,
} from "@/domain/home-section";

export interface SectionDraft {
  manual: boolean;
  picks: HomeSectionItem[];
}

function draftOf(section: HomeSection): SectionDraft {
  return { manual: section.manual, picks: startingPicks(section) };
}

/**
 * The editable copy of one «Bosh sahifa» section: the mode and the ordered picks. «Qo‘lda» starts
 * from what customers see now (the saved picks, or the automatic choice cut to the limit); going
 * back to «Avtomatik» keeps the list in memory until the page reloads. A change of what is saved
 * (this card's save, or another admin's) replaces the draft; another card's save does not.
 */
export function useSectionDraft(section: HomeSection) {
  // Keyed on what is saved, not on the object: saving another card refreshes the route and hands
  // every card a new object, which must not wipe this card's unsaved edits.
  const signature = savedSignature(section);
  const [source, setSource] = useState(signature);
  const [draft, setDraft] = useState(() => draftOf(section));
  if (signature !== source) {
    setSource(signature);
    setDraft(draftOf(section));
  }
  const full = draft.picks.length >= section.limit;
  return {
    draft,
    full,
    changed: draftChanged(section, draft),
    ids: draftIds(draft),
    setManual: (manual: boolean) => setDraft((current) => ({ ...current, manual })),
    add: (item: HomeSectionItem) =>
      setDraft((current) =>
        current.picks.length >= section.limit || current.picks.some((pick) => pick.id === item.id)
          ? current
          : { ...current, picks: [...current.picks, { ...item, issue: null }] },
      ),
    remove: (id: string) =>
      setDraft((current) => ({
        ...current,
        picks: current.picks.filter((pick) => pick.id !== id),
      })),
    move: (from: number, to: number): boolean => {
      if (to < 0 || to >= draft.picks.length) return false;
      setDraft((current) => ({ ...current, picks: moveItem(current.picks, from, to) }));
      return true;
    },
    reset: () => setDraft(draftOf(section)),
  };
}
