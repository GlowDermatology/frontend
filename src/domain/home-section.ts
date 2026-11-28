/**
 * The storefront landing's sections staff can fill by hand (admin «Bosh sahifa», contract §2.21).
 * A section with no picks is automatic (the shop's own rules); a saved pick that cannot show now
 * (hidden, no photo in the carousel, promo ended) is skipped by the landing and flagged here.
 */

export const HOME_SECTION_KEYS = [
  "spotlight",
  "new",
  "promo",
  "bestsellers",
  "categories",
  "specialists",
] as const;
export type HomeSectionKey = (typeof HOME_SECTION_KEYS)[number];

export const HOME_PICK_ISSUES = ["hidden", "no_image", "not_promo"] as const;
export type HomePickIssue = (typeof HOME_PICK_ISSUES)[number];

/** What a section lists: products (searched), categories or specialists (chosen from a list). */
export type HomeSectionKind = "products" | "categories" | "specialists";

export interface HomeSectionItem {
  /** Product or specialist id, or the category slug: what a save sends back. */
  id: string;
  name: string;
  imageUrl: string | null;
  /** Why a saved pick does not show on the landing now; `null` when it does. */
  issue: HomePickIssue | null;
}

export interface HomeSection {
  key: HomeSectionKey;
  /** Staff filled it by hand; `false` = automatic. */
  manual: boolean;
  /** The most picks the section takes. */
  limit: number;
  /** The saved picks in order (empty when automatic). */
  picks: HomeSectionItem[];
  /** What the automatic rule shows now: the starting point of «Qo‘lda tahrirlash». */
  automatic: HomeSectionItem[];
}

export function homeSectionKind(key: HomeSectionKey): HomeSectionKind {
  if (key === "categories") return "categories";
  if (key === "specialists") return "specialists";
  return "products";
}

export function isHomeSectionKey(value: unknown): value is HomeSectionKey {
  return typeof value === "string" && (HOME_SECTION_KEYS as ReadonlyArray<string>).includes(value);
}

/**
 * The list a section starts editing from: its saved picks, or (automatic) the current automatic
 * choice, cut to the limit, so «Qo‘lda» begins with what customers see now.
 */
export function startingPicks(section: HomeSection): HomeSectionItem[] {
  const source = section.manual ? section.picks : section.automatic;
  return source.slice(0, section.limit).map((item) => ({ ...item }));
}

/**
 * What is saved, as one comparable value (the mode and the pick ids in order). A route refresh
 * hands every section a new object; only a change of this value (a save, another admin's change)
 * may replace a draft being edited.
 */
export function savedSignature(section: Pick<HomeSection, "manual" | "picks">): string {
  return `${section.manual ? "manual" : "automatic"}:${section.picks.map((item) => item.id).join(",")}`;
}

/** Whether a draft differs from what is saved (the mode, or the ids and their order). */
export function draftChanged(
  section: HomeSection,
  draft: { manual: boolean; picks: ReadonlyArray<HomeSectionItem> },
): boolean {
  if (draft.manual !== section.manual) return true;
  if (!draft.manual) return false;
  const saved = section.picks.map((item) => item.id);
  return (
    saved.length !== draft.picks.length ||
    draft.picks.some((item, index) => item.id !== saved[index])
  );
}

/** The ids a save sends: the picks in order, or none (automatic again). */
export function draftIds(draft: {
  manual: boolean;
  picks: ReadonlyArray<HomeSectionItem>;
}): string[] {
  return draft.manual ? draft.picks.map((item) => item.id) : [];
}
