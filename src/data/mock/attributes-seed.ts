import type { AttributeKind } from "@/domain/attribute";

/**
 * The mock brands, skin types and concerns, mirroring the backend's seeds (slug, then the
 * Uzbek, Russian and English names). The row id is its place + 1; the catalog fixture assigns
 * products by those ids. Kept free of the catalog so the catalog can import it.
 */
export const ATTRIBUTE_SEED: Record<
  AttributeKind,
  ReadonlyArray<readonly [slug: string, uz: string, ru: string, en: string]>
> = {
  brands: [
    ["la-roche-posay", "La Roche-Posay", "La Roche-Posay", "La Roche-Posay"],
    ["cerave", "CeraVe", "CeraVe", "CeraVe"],
    ["avene", "Avène", "Avène", "Avène"],
    ["bioderma", "Bioderma", "Bioderma", "Bioderma"],
    ["the-ordinary", "The Ordinary", "The Ordinary", "The Ordinary"],
  ],
  "skin-types": [
    ["normal", "Normal", "Нормальная", "Normal"],
    ["dry", "Quruq", "Сухая", "Dry"],
    ["oily", "Yog‘li", "Жирная", "Oily"],
    ["combination", "Aralash", "Комбинированная", "Combination"],
    ["sensitive", "Sezgir", "Чувствительная", "Sensitive"],
  ],
  concerns: [
    ["acne", "Husnbuzarlar", "Акне", "Acne"],
    ["pigmentation", "Pigmentatsiya", "Пигментация", "Pigmentation"],
    ["ageing", "Yoshga qarshi", "Возрастные изменения", "Ageing"],
    ["dehydration", "Namsizlanish", "Обезвоженность", "Dehydration"],
    ["redness", "Qizarish", "Покраснение", "Redness"],
    ["pores", "Kengaygan teshiklar", "Расширенные поры", "Pores"],
  ],
};

/** The fixture's attribute ids of the product at `index` (a few have none, brand 5 is unused). */
export function seedAttributesOf(index: number): {
  brandId: number | null;
  skinTypeIds: number[];
  concernIds: number[];
} {
  const skins = ATTRIBUTE_SEED["skin-types"].length;
  const concerns = ATTRIBUTE_SEED.concerns.length;
  return {
    brandId: index % 9 === 8 ? null : (index % 4) + 1,
    skinTypeIds: index % 3 === 0 ? [] : [(index % skins) + 1, ((index + 2) % skins) + 1],
    concernIds: index % 2 === 0 ? [(index % concerns) + 1] : [],
  };
}
