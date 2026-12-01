import type { AttributesCopy } from "./copy";

/**
 * The header row of the attributes table. Plain markup (no hooks) so the three tabs share it and
 * it renders on its own in tests.
 */
export function AttributesTableHead({ t }: { t: AttributesCopy["list"] }) {
  return (
    <thead>
      <tr>
        <th scope="col">{t.order}</th>
        <th scope="col">{t.name}</th>
        <th scope="col">{t.slug}</th>
        <th scope="col" className="text-right!">
          {t.products}
        </th>
        <th scope="col">{t.status}</th>
        <th scope="col">
          <span className="sr-only">{t.actions}</span>
        </th>
      </tr>
    </thead>
  );
}
