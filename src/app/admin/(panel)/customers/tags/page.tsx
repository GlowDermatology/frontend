import { Suspense } from "react";

import { TagsContent } from "@/features/admin/customer-tags/tags-content";
import { PageSkeleton } from "@/features/admin/shared/skeleton";
import { pageMetadata } from "@/features/admin/shell/page-metadata";

export function generateMetadata() {
  return pageMetadata("customerTags");
}

export default function CustomerTagsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TagsContent />
    </Suspense>
  );
}
