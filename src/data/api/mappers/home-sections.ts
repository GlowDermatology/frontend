import {
  HOME_PICK_ISSUES,
  isHomeSectionKey,
  type HomePickIssue,
  type HomeSection,
  type HomeSectionItem,
} from "@/domain/home-section";

import type { ApiHomeSection, ApiHomeSectionItem } from "../types";

/**
 * The «Bosh sahifa» API (admin contract §2.21) → the domain. An unknown issue reads as `null` (the
 * pick shows), an unknown section key drops the section (a newer backend's section this build
 * cannot edit).
 */

function issueOf(value: unknown): HomePickIssue | null {
  return (HOME_PICK_ISSUES as ReadonlyArray<unknown>).includes(value)
    ? (value as HomePickIssue)
    : null;
}

export function mapHomeSectionItem(api: ApiHomeSectionItem): HomeSectionItem {
  return {
    id: String(api.id),
    name: api.name,
    imageUrl: api.image_url ?? null,
    issue: issueOf(api.issue),
  };
}

export function mapHomeSection(api: ApiHomeSection): HomeSection | null {
  if (!isHomeSectionKey(api.key)) return null;
  return {
    key: api.key,
    manual: api.manual,
    limit: api.limit,
    picks: api.picks.map(mapHomeSectionItem),
    automatic: api.automatic.map(mapHomeSectionItem),
  };
}
