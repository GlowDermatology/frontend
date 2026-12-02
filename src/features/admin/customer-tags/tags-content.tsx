import { requireStaff } from "@/data/auth";
import { listCustomerTags } from "@/data/customer-crm";

import { TagsView } from "./tags-view";

/** Data boundary of /admin/customers/tags: every customer tag, ordered by position. */
export async function TagsContent() {
  await requireStaff();
  const tags = await listCustomerTags();
  return <TagsView tags={tags} />;
}
