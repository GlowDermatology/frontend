import { Suspense } from "react";

import { HeroSlidesContent } from "@/features/admin/hero-slides/hero-slides-content";
import { PageSkeleton } from "@/features/admin/shared/skeleton";
import { pageMetadata } from "@/features/admin/shell/page-metadata";

export function generateMetadata() {
  return pageMetadata("heroSlides");
}

export default function HeroSlidesPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <HeroSlidesContent />
    </Suspense>
  );
}
