"use client";

import { Badge } from "@/components/ui/badge";
import { IconButton } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type { HomeSectionItem } from "@/domain/home-section";
import { useCopy } from "@/lib/i18n/admin-context";

import { ReorderButtons } from "../shared/reorder-buttons";
import { homeSectionsCopy } from "./copy";
import { PickThumb } from "./pick-thumb";

interface PickListProps {
  label: string;
  picks: ReadonlyArray<HomeSectionItem>;
  onMove: (from: number, to: number) => boolean;
  onRemove: (id: string) => void;
}

/**
 * A hand-filled section's picks in their landing order: the picture, the name, why it does not
 * show now (if so), the up/down arrows and «olib tashlash».
 */
export function PickList({ label, picks, onMove, onRemove }: PickListProps) {
  const t = useCopy(homeSectionsCopy);
  return (
    <ol aria-label={label} className="m-0 flex list-none flex-col gap-1.5 p-0" data-pick-list="">
      {picks.map((pick, index) => (
        <li
          key={pick.id}
          data-pick={pick.id}
          className="flex items-center gap-3 rounded-md border border-line bg-surface-raised px-2.5 py-2"
        >
          <PickThumb src={pick.imageUrl} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="truncate text-body-sm font-semibold text-ink">{pick.name}</span>
            {pick.issue && (
              <Badge tone="warning" className="self-start">
                {t.issue[pick.issue]}
              </Badge>
            )}
          </span>
          <ReorderButtons subject={pick.name} index={index} count={picks.length} onMove={onMove} />
          <IconButton
            size="sm"
            aria-label={t.remove(pick.name)}
            onClick={() => onRemove(pick.id)}
            className="size-8 rounded-sm text-ink-muted hover:bg-danger-soft hover:text-danger"
          >
            <Icon name="close" size={16} />
          </IconButton>
        </li>
      ))}
    </ol>
  );
}
