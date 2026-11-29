import { Suspense } from "react";

import { requireStaff } from "@/data/auth";
import { HeroPreviewFrame } from "@/features/admin/hero-slides/preview-frame";
import { pageMetadata } from "@/features/admin/shell/page-metadata";

export function generateMetadata() {
  return pageMetadata("heroSlidePreview");
}

/**
 * The bare page the hero slide editor frames for its live preview: inside the admin's sign-in, outside
 * the panel's chrome, with the document the admin root layout gives every page (`globals.css` and the
 * storefront's Cormorant / Manrope variables). `next.config.ts` lets this one path be framed by its own
 * origin. It shows nothing until the editor posts a slide.
 */
async function Preview() {
  await requireStaff();
  return <HeroPreviewFrame />;
}

export default function HeroSlidePreviewPage() {
  return (
    <Suspense fallback={null}>
      <Preview />
    </Suspense>
  );
}
