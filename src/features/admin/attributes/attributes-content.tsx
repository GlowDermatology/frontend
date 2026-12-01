import { getAttributes } from "@/data/attributes";
import { requireStaff } from "@/data/auth";
import { parseAttributeKind } from "@/domain/attribute";

import { firstParam, positiveInt, type SearchParams } from "../shared/url-state";
import { AttributesView } from "./attributes-view";

/** Data boundary of /admin/attributes: the kind of `?kind=`, every row ordered by position. */
export async function AttributesContent({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireStaff();
  const params = await searchParams;
  const kind = parseAttributeKind(firstParam(params, "kind"));
  const attributes = await getAttributes(kind);
  return (
    <AttributesView
      key={kind}
      kind={kind}
      attributes={attributes}
      page={positiveInt(firstParam(params, "page"), 1)}
    />
  );
}
