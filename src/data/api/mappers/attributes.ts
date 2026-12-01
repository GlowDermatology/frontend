import type { CatalogAttribute } from "@/domain/attribute";

import type { AttributeEditValues, AttributeFormValues } from "../../attributes.schema";
import type { ApiAttribute, ApiAttributePatch, ApiAttributeWrite } from "../types";

/** A brand / skin type / concern row (backend B2) → the FE domain type. */
export function mapAttribute(api: ApiAttribute): CatalogAttribute {
  return {
    id: api.id,
    slug: api.slug,
    name: { uz: api.name.uz, ru: api.name.ru, en: api.name.en },
    position: api.position,
    isActive: api.is_active,
    productCount: api.product_count,
  };
}

/** Body of `POST <kind>/`. */
export function attributeCreateBody(values: AttributeFormValues): ApiAttributeWrite {
  return {
    slug: values.slug,
    name: { uz: values.name.uz, ru: values.name.ru, en: values.name.en },
    is_active: values.isActive,
  };
}

/** Body of `PATCH <kind>/{slug}/`: the slug never changes, so it is never sent. */
export function attributePatchBody(values: AttributeEditValues): ApiAttributePatch {
  return {
    name: { uz: values.name.uz, ru: values.name.ru, en: values.name.en },
    is_active: values.isActive,
  };
}
