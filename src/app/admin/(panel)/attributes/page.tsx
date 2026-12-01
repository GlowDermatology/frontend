import { Suspense } from "react";

import { AttributesContent } from "@/features/admin/attributes/attributes-content";
import { PageSkeleton } from "@/features/admin/shared/skeleton";
import { pageMetadata } from "@/features/admin/shell/page-metadata";

export function generateMetadata() {
  return pageMetadata("attributes");
}

export default function AttributesPage({ searchParams }: PageProps<"/admin/attributes">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AttributesContent searchParams={searchParams} />
    </Suspense>
  );
}
