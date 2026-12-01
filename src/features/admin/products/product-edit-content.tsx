import { notFound } from "next/navigation";

import { getAssistantStatus } from "@/data/assistant";
import { getProductAttributeOptions } from "@/data/attributes";
import { requireStaff } from "@/data/auth";
import { getCategories } from "@/data/categories";
import { requestNow } from "@/data/now";
import { getCatalogStats, getProduct } from "@/data/products";
import { getSceneSetup } from "@/data/scenes";
import { catalogDataCopy } from "@/domain/copy/catalog";
import { productDisplayName } from "@/domain/product";
import { getAdminLocale, getFormat } from "@/lib/i18n/admin-locale";

import { RecordVisit } from "../shell/palette/record-visit";
import { ProductEditor } from "./product-editor";

export async function ProductEditContent({ params }: { params: Promise<{ productId: string }> }) {
  await requireStaff();
  const { productId } = await params;
  const [product, stats, categories, attributes, fmt, locale, now, assistant, scenes] =
    await Promise.all([
      getProduct(productId),
      getCatalogStats(),
      getCategories(),
      getProductAttributeOptions(),
      getFormat(),
      getAdminLocale(),
      requestNow(),
      getAssistantStatus(),
      getSceneSetup(),
    ]);
  if (!product) notFound();
  // When stock was last read from Billz, relative to the server's now, in the admin language.
  const lastSync = stats.lastSyncAt
    ? fmt.ago(stats.lastSyncAt, now)
    : catalogDataCopy[locale].neverSynced;

  return (
    <>
      <RecordVisit
        kind="product"
        id={product.id}
        title={productDisplayName(product)}
        subtitle={product.billzId}
      />
      <ProductEditor
        product={product}
        assistant={assistant}
        scenes={scenes}
        categories={categories}
        attributes={attributes}
        lastSyncLabel={lastSync}
      />
    </>
  );
}
