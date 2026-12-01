import type { AttributeKind, CatalogAttribute } from "@/domain/attribute";

import { ATTRIBUTES } from "./attributes";

/** Mock implementation of `src/data/attributes.ts`: ordered by position. */
export async function getAttributes(kind: AttributeKind): Promise<CatalogAttribute[]> {
  return [...ATTRIBUTES[kind]].sort((a, b) => a.position - b.position);
}
