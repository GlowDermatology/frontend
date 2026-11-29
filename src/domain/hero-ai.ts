/**
 * The AI's part in a hero slide (admin contract §2.22, «AI texts» and «AI pictures»). Pure and
 * framework-free: the keys an assistant job of mode `hero` answers with, which suggestions the review
 * pre-selects, and how the chosen ones go into the editor's unsaved values.
 *
 * Keys: `hero.<lang>.<part>` for the texts (`part` = headline, subtitle, badge, benefit1..3) and
 * `hero.icon.<n>` for a benefit's icon. The job writes nothing: the editor takes what the person chose
 * into its form and records the choice.
 */

import type { AssistantSuggestion } from "./assistant";
import { HERO_BENEFIT_ICONS, isHeroBenefitIcon, type HeroBenefitIcon } from "./hero";
import {
  HERO_BADGE_MAX,
  HERO_BENEFIT_MAX,
  HERO_HEADLINE_MAX,
  HERO_LANGUAGES,
  HERO_SUBTITLE_MAX,
  type AdminHeroBenefit,
  type HeroImageShape,
  type HeroLanguage,
  type HeroTexts,
} from "./hero-admin";

export const HERO_TEXT_PARTS = [
  "headline",
  "subtitle",
  "badge",
  "benefit1",
  "benefit2",
  "benefit3",
] as const;
export type HeroTextPart = (typeof HERO_TEXT_PARTS)[number];

/** The longest text of each part (the server's own limits). */
export const HERO_PART_MAX: Record<HeroTextPart, number> = {
  headline: HERO_HEADLINE_MAX,
  subtitle: HERO_SUBTITLE_MAX,
  badge: HERO_BADGE_MAX,
  benefit1: HERO_BENEFIT_MAX,
  benefit2: HERO_BENEFIT_MAX,
  benefit3: HERO_BENEFIT_MAX,
};

/** What the AI reads and writes of the form: its texts and benefits. */
export interface HeroTextValues {
  headline: HeroTexts;
  subtitle: HeroTexts;
  badge: HeroTexts;
  benefits: AdminHeroBenefit[];
}

export type ParsedHeroKey =
  | { kind: "text"; language: HeroLanguage; part: HeroTextPart }
  | { kind: "icon"; benefit: 1 | 2 | 3 };

export const heroTextKey = (language: HeroLanguage, part: HeroTextPart) =>
  `hero.${language}.${part}`;
export const heroIconKey = (benefit: number) => `hero.icon.${benefit}`;

/** `benefit2` → 2; `null` for a part that is not a benefit. */
export function benefitOfPart(part: HeroTextPart): 1 | 2 | 3 | null {
  return part.startsWith("benefit") ? (Number(part.slice(-1)) as 1 | 2 | 3) : null;
}

export function parseHeroKey(key: string): ParsedHeroKey | null {
  const parts = key.split(".");
  if (parts.length !== 3 || parts[0] !== "hero") return null;
  if (parts[1] === "icon") {
    const benefit = Number(parts[2]);
    return benefit === 1 || benefit === 2 || benefit === 3 ? { kind: "icon", benefit } : null;
  }
  const language = parts[1] as HeroLanguage;
  const part = parts[2] as HeroTextPart;
  return HERO_LANGUAGES.includes(language) && HERO_TEXT_PARTS.includes(part)
    ? { kind: "text", language, part }
    : null;
}

/** The form's value of a key (`""` = empty, also for a benefit that does not exist). */
export function heroKeyValue(values: HeroTextValues, key: string): string {
  const parsed = parseHeroKey(key);
  if (!parsed) return "";
  if (parsed.kind === "icon") return values.benefits[parsed.benefit - 1]?.icon ?? "";
  const benefit = benefitOfPart(parsed.part);
  if (benefit) return values.benefits[benefit - 1]?.text[parsed.language] ?? "";
  return values[parsed.part as "headline" | "subtitle" | "badge"][parsed.language] ?? "";
}

/**
 * `current` of a start: every key → the form's value now, clipped to its limit. The server reports a
 * suggestion equal to it as `unchanged`, so writing one part again never touches the others.
 */
export function heroTextCurrent(values: HeroTextValues): Record<string, string> {
  const current: Record<string, string> = {};
  for (const language of HERO_LANGUAGES) {
    for (const part of HERO_TEXT_PARTS) {
      const key = heroTextKey(language, part);
      current[key] = heroKeyValue(values, key).trim().slice(0, HERO_PART_MAX[part]);
    }
  }
  for (const benefit of [1, 2, 3]) {
    const icon = values.benefits[benefit - 1]?.icon;
    if (icon) current[heroIconKey(benefit)] = icon;
  }
  return current;
}

/** The keys a request asks for (as the server lists them): texts per language, then the icons. */
export function heroTextTargets(
  languages: ReadonlyArray<HeroLanguage> = HERO_LANGUAGES,
  parts: ReadonlyArray<HeroTextPart> = HERO_TEXT_PARTS,
): string[] {
  const keys: string[] = [];
  for (const language of HERO_LANGUAGES) {
    if (!languages.includes(language)) continue;
    for (const part of HERO_TEXT_PARTS)
      if (parts.includes(part)) keys.push(heroTextKey(language, part));
  }
  for (const part of HERO_TEXT_PARTS) {
    const benefit = benefitOfPart(part);
    if (benefit && parts.includes(part)) keys.push(heroIconKey(benefit));
  }
  return keys;
}

type Suggested = Pick<AssistantSuggestion, "key" | "suggested" | "warnings">;

/**
 * Whether the review pre-selects a suggestion: only into an empty field, and never one the server
 * flagged as a claim the product data does not make. An icon follows its benefit: pre-selected when
 * the benefit has no Uzbek text yet (it would be new).
 */
export function isPreselected(suggestion: Suggested, values: HeroTextValues): boolean {
  if (suggestion.warnings.includes("unsupported_claim")) return false;
  const parsed = parseHeroKey(suggestion.key);
  if (!parsed || !suggestion.suggested.trim()) return false;
  if (parsed.kind === "icon") {
    return !(values.benefits[parsed.benefit - 1]?.text.uz ?? "").trim();
  }
  return heroKeyValue(values, suggestion.key).trim() === "";
}

/** The keys pre-selected when the review opens (see `isPreselected`). */
export function defaultHeroChoices(
  suggestions: ReadonlyArray<Suggested>,
  values: HeroTextValues,
): string[] {
  return suggestions
    .filter((suggestion) => isPreselected(suggestion, values))
    .map((suggestion) => suggestion.key);
}

const emptyTexts = (): HeroTexts => ({ uz: "", ru: "", en: "" });

/**
 * The chosen suggestions written into the form's values (nothing is saved). Texts replace their field.
 * A benefit takes its texts and its icon together: one that does not exist yet is added only when it
 * gets an Uzbek text (the server keeps no benefit without one), with the suggested icon whether or not
 * the icon was ticked; an icon alone changes an existing benefit only. Benefits stay in their order,
 * without gaps. `applied` are the keys that really went in: what `accept` records.
 */
export function applyHeroSuggestions(
  values: HeroTextValues,
  suggestions: ReadonlyArray<Suggested>,
  chosen: Iterable<string>,
): { values: HeroTextValues; applied: string[] } {
  const wanted = new Set(chosen);
  const byKey = new Map(suggestions.map((suggestion) => [suggestion.key, suggestion.suggested]));
  const applied: string[] = [];
  const next: HeroTextValues = {
    headline: { ...values.headline },
    subtitle: { ...values.subtitle },
    badge: { ...values.badge },
    benefits: [],
  };
  const take = (key: string): string | null => {
    const text = byKey.get(key)?.trim();
    return wanted.has(key) && text ? text : null;
  };

  for (const language of HERO_LANGUAGES) {
    for (const part of ["headline", "subtitle", "badge"] as const) {
      const key = heroTextKey(language, part);
      const text = take(key);
      if (text === null) continue;
      next[part][language] = text.slice(0, HERO_PART_MAX[part]);
      applied.push(key);
    }
  }

  const used = new Set<HeroBenefitIcon>();
  for (const benefit of [1, 2, 3] as const) {
    const existing = values.benefits[benefit - 1];
    const part = `benefit${benefit}` as HeroTextPart;
    const texts = existing ? { ...existing.text } : emptyTexts();
    const taken: string[] = [];
    for (const language of HERO_LANGUAGES) {
      const key = heroTextKey(language, part);
      const text = take(key);
      if (text === null) continue;
      texts[language] = text.slice(0, HERO_BENEFIT_MAX);
      taken.push(key);
    }
    // A new benefit needs its Uzbek text: without one nothing of it is taken.
    if (!existing && !texts.uz.trim()) continue;
    const iconKey = heroIconKey(benefit);
    const suggestedIcon = byKey.get(iconKey);
    const iconChosen = wanted.has(iconKey) && isHeroBenefitIcon(suggestedIcon);
    let icon: HeroBenefitIcon;
    if (iconChosen) icon = suggestedIcon as HeroBenefitIcon;
    else if (existing) icon = existing.icon;
    else if (isHeroBenefitIcon(suggestedIcon)) icon = suggestedIcon;
    else icon = HERO_BENEFIT_ICONS.find((candidate) => !used.has(candidate)) ?? "sparkles";
    used.add(icon);
    applied.push(...taken);
    if (iconChosen) applied.push(iconKey);
    next.benefits.push({ icon, text: texts });
  }
  return { values: next, applied };
}

/* --- AI pictures --- */

/** What starting a hero picture asks for: one of the product's photos in a template's or a typed scene. */
export interface HeroPictureRequest {
  slideId: string;
  shape: HeroImageShape;
  /** A photo of the slide's product; absent = its main one. */
  imageId?: string;
  templateId?: string;
  customPrompt?: string;
}

/** A photo of the slide's product the picture can be made from. */
export interface HeroProductPhoto {
  id: string;
  url: string;
  main: boolean;
}

/** The pixels the image model makes for each shape (nothing is cropped afterwards). */
export const HERO_AI_SIZE: Record<HeroImageShape, { width: number; height: number }> = {
  desktop: { width: 1600, height: 1280 },
  mobile: { width: 1024, height: 1280 },
};
