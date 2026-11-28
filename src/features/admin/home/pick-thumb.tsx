import Image from "next/image";

import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";

/** A pick's 40×40 picture, or a placeholder (a category or specialist without one). */
export function PickThumb({ src, className }: { src: string | null; className?: string }) {
  return (
    <span
      className={cn(
        "relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-surface text-ink-muted",
        className,
      )}
    >
      {src ? (
        <Image src={src} alt="" fill sizes="40px" className="object-cover" />
      ) : (
        <Icon name="image" size={16} />
      )}
    </span>
  );
}
