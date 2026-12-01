import { z } from "zod";

import {
  ATTRIBUTE_KINDS,
  ATTRIBUTE_SLUG_PATTERN,
  isReservedAttributeSlug,
} from "@/domain/attribute";
import { catalogDataCopy, type CatalogDataCopy } from "@/domain/copy/catalog";
import { localized, type LocalizedOf } from "@/lib/i18n/localized";

/**
 * Validation for the attribute dialogs (brands, skin types, concerns; backend B2), shared by the
 * form and the Server Actions: one schema per admin language. The slug is immutable after
 * creation (`PATCH` answers `read_only` for it): the edit dialog shows it read-only and
 * `updateAttribute` never sends it. Names mirror the API: `uz` 2..60 required, `ru` / `en` ≤ 60
 * optional.
 */

function slugSchema(m: CatalogDataCopy) {
  return z
    .string()
    .trim()
    .regex(ATTRIBUTE_SLUG_PATTERN, m.categorySlugInvalid)
    .refine((slug) => !isReservedAttributeSlug(slug), { error: m.slugReserved });
}

export const attributeSchemas = localized(catalogDataCopy, (m) => {
  const optionalName = z.string().trim().max(60, m.maxChars(60));
  const form = z.object({
    slug: slugSchema(m),
    name: z.object({
      uz: z.string().trim().min(2, m.attributeNameUzRequired).max(60, m.maxChars(60)),
      ru: optionalName,
      en: optionalName,
    }),
    isActive: z.boolean(),
  });
  return {
    kind: z.enum(ATTRIBUTE_KINDS),
    slug: slugSchema(m),
    form,
    /** The editable part of an existing attribute (everything but the slug). */
    edit: form.omit({ slug: true }),
  };
});

export type AttributeFormValues = z.infer<LocalizedOf<typeof attributeSchemas>["form"]>;
export type AttributeEditValues = z.infer<LocalizedOf<typeof attributeSchemas>["edit"]>;

export const EMPTY_ATTRIBUTE: AttributeFormValues = {
  slug: "",
  name: { uz: "", ru: "", en: "" },
  isActive: true,
};
