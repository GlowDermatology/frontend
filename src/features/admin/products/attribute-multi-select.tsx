"use client";

import { Badge } from "@/components/ui/badge";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { Icon } from "@/components/ui/icon";
import type { CatalogAttribute } from "@/domain/attribute";
import { MAX_PRODUCT_ATTRIBUTES, toggleId } from "@/domain/attribute";

export interface AttributeMultiSelectTexts {
  /** Accessible name of the list of chosen values and of the picker. */
  label: string;
  /** The picker button while it can add. */
  pick: string;
  /** Shown instead of the chips while nothing is chosen. */
  none: string;
  noOptions: string;
  allPicked: string;
  inactive: string;
  unknown: string;
  /** The picker button at the limit: why it cannot add. */
  limit: string;
  remove: (name: string) => string;
}

interface AttributeMultiSelectProps {
  options: ReadonlyArray<CatalogAttribute>;
  value: ReadonlyArray<number>;
  onChange: (ids: number[]) => void;
  texts: AttributeMultiSelectTexts;
  max?: number;
  /** From `Field`: the picker's id, description and invalid state. */
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean | "true" | "false";
}

/**
 * Token-style multi-select: the chosen values as removable chips, and a searchable picker
 * (`Combobox`) that adds one more from the values still free. Inactive values stay selectable and
 * carry an "inactive" badge; a chosen id the list does not know (deleted elsewhere) keeps its chip
 * so it can still be removed. At the limit the picker says why it is unavailable.
 */
export function AttributeMultiSelect({
  options,
  value,
  onChange,
  texts,
  max = MAX_PRODUCT_ATTRIBUTES,
  id,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
}: AttributeMultiSelectProps) {
  const free: ComboboxOption<string>[] = options
    .filter((option) => !value.includes(option.id))
    .map((option) => ({
      value: String(option.id),
      text: `${option.name.uz} ${option.name.ru} ${option.name.en} ${option.slug}`,
      label: option.name.uz || option.slug,
      ...(option.isActive ? {} : { description: texts.inactive }),
    }));
  const full = value.length >= max;
  const byId = new Map(options.map((option) => [option.id, option]));

  return (
    <div className="flex flex-col gap-2.5">
      {value.length > 0 ? (
        <ul aria-label={texts.label} className="m-0 flex list-none flex-wrap gap-1.5 p-0">
          {value.map((chosen) => {
            const option = byId.get(chosen);
            const name = option ? option.name.uz || option.slug : texts.unknown;
            return (
              <li
                key={chosen}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-gold-soft py-0.5 pr-1 pl-3 text-body-sm font-semibold text-ink"
              >
                <span>{name}</span>
                {option && !option.isActive && (
                  <Badge tone="neutral" dot={false}>
                    {texts.inactive}
                  </Badge>
                )}
                <button
                  type="button"
                  aria-label={texts.remove(name)}
                  onClick={() => onChange(toggleId(value, chosen))}
                  className="inline-flex size-7 items-center justify-center rounded-full text-ink-muted transition-colors duration-150 hover:bg-line hover:text-ink"
                >
                  <Icon name="close" size={14} />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="m-0 text-body-sm text-ink-muted">{texts.none}</p>
      )}
      <Combobox<string>
        label={texts.label}
        id={id}
        describedBy={describedBy}
        invalid={invalid === true || invalid === "true"}
        trigger={<span className="truncate">{texts.pick}</span>}
        placeholder={options.length === 0 ? texts.noOptions : undefined}
        options={free}
        value=""
        onValueChange={(next) => onChange(toggleId(value, Number(next)))}
        triggerClassName="self-start"
        disabledReason={
          full
            ? texts.limit
            : options.length === 0
              ? texts.noOptions
              : free.length === 0 && texts.allPicked
        }
      />
    </div>
  );
}
