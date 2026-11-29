import type { ReactNode } from "react";

import type { HeroBenefitIcon } from "@/domain/hero";

/**
 * The benefit icons of a hero slide: thin 24×24 strokes, one per name of the allowlist
 * (`HERO_BENEFIT_ICONS`). A slide can name no other icon, so nothing a model or a person typed is ever
 * drawn as markup.
 */
const PATHS: Record<HeroBenefitIcon, ReactNode> = {
  droplet: <path d="M12 3.5c3.2 3.6 5.5 6.6 5.5 9.6a5.5 5.5 0 0 1-11 0c0-3 2.3-6 5.5-9.6Z" />,
  leaf: (
    <>
      <path d="M5 19c0-8 5-13.5 14-14 .5 9-4 14-12 14-.7 0-1.4 0-2 0Z" />
      <path d="M5 19c2.5-4.5 5.5-7.5 9.5-9.5" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3.5 19 6v5.5c0 4.3-2.8 7.6-7 9-4.2-1.4-7-4.7-7-9V6l7-2.5Z" />
      <path d="m9 12 2.2 2.2L15.2 10" />
    </>
  ),
  sparkles: (
    <>
      <path d="M11 4.5c.6 3.7 2 5.1 5.5 5.7-3.5.6-4.9 2-5.5 5.7-.6-3.7-2-5.1-5.5-5.7C9 9.6 10.4 8.2 11 4.5Z" />
      <path d="M18 14.5c.3 1.7.9 2.3 2.5 2.6-1.6.3-2.2.9-2.5 2.6-.3-1.7-.9-2.3-2.5-2.6 1.6-.3 2.2-.9 2.5-2.6Z" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="3.8" />
      <path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M5.6 18.4l1.6-1.6M16.8 7.2l1.6-1.6" />
    </>
  ),
  moon: <path d="M19.5 14.2A7.8 7.8 0 0 1 9.8 4.5a7.8 7.8 0 1 0 9.7 9.7Z" />,
  feather: (
    <>
      <path d="M19 5c-5.5-.5-10 3-11.5 8.5L6.5 17.5l4-1C16 15 19.5 10.5 19 5Z" />
      <path d="M4.5 19.5 13 11M10.5 16.5H15" />
    </>
  ),
  flask: (
    <>
      <path d="M9.5 3.5h5M10.5 3.5v5.7L5.6 17.6A1.9 1.9 0 0 0 7.2 20.5h9.6a1.9 1.9 0 0 0 1.6-2.9L13.5 9.2V3.5" />
      <path d="M8 15h8" />
    </>
  ),
  heart: (
    <path d="M12 19.5c-4.6-3.4-7.5-6.2-7.5-9.5A3.9 3.9 0 0 1 12 8.3a3.9 3.9 0 0 1 7.5 1.7c0 3.3-2.9 6.1-7.5 9.5Z" />
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  layers: (
    <>
      <path d="m12 4 8 4.2-8 4.2-8-4.2L12 4Z" />
      <path d="m4.5 12.3 7.5 3.9 7.5-3.9M4.5 16.1 12 20l7.5-3.9" />
    </>
  ),
  wind: (
    <path d="M3.5 9.5h9.7a2.7 2.7 0 1 0-2.7-2.7M3.5 13h14.2a2.8 2.8 0 1 1-2.8 2.8M3.5 16.5h6.5" />
  ),
};

export function BenefitIcon({ name, size = 20 }: { name: HeroBenefitIcon; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PATHS[name]}
    </svg>
  );
}
