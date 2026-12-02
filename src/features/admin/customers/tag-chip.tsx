import { tagColorClasses, tagLabel, type CustomerTag } from "@/domain/customer-crm";
import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/i18n/locales";

/** The colour dot of a tag; decorative (the name always sits beside it). */
export function TagDot({ color, className }: { color: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("size-2.5 shrink-0 rounded-full", tagColorClasses(color).dot, className)}
    />
  );
}

/**
 * A tag as a chip: the soft fill and the dot carry the colour, the name stays in ink, so the chip
 * reads in the light and the Espresso themes and never relies on colour alone.
 */
export function TagChip({
  tag,
  locale,
  className,
}: {
  tag: Pick<CustomerTag, "name" | "color">;
  locale: Locale;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 text-[12px] leading-7 font-semibold text-ink",
        tagColorClasses(tag.color).soft,
        className,
      )}
    >
      <TagDot color={tag.color} />
      <span className="truncate">{tagLabel(tag, locale)}</span>
    </span>
  );
}
