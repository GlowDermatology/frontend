import type { Tone } from "@/components/ui/badge";
import type { HeroSlideState } from "@/domain/hero-admin";

/** The badge tone of each state a slide can be in. */
export const STATE_TONE: Record<HeroSlideState, Tone> = {
  draft: "neutral",
  published: "success",
  changes: "warning",
  scheduled: "gold",
  ended: "muted",
  product_hidden: "danger",
  archived: "muted",
};
