import Link from "next/link";

import { buttonStyles } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type { Locale } from "@/lib/i18n/locales";

import { bookingCopy } from "../copy/booking";
import { shopPath } from "../routing/routes";

/** The page's answer when the appointment cannot be rescheduled (unknown, closed or too soon). */
export function RescheduleUnavailable({ locale }: { locale: Locale }) {
  const copy = bookingCopy[locale].booking.reschedule;
  return (
    <section
      role="status"
      className="flex flex-col items-start gap-4 rounded-lg border border-line bg-surface-raised p-[clamp(18px,2.4vw,28px)]"
    >
      <span className="flex size-12 items-center justify-center rounded-full bg-gold-soft text-gold-ink">
        <Icon name="alert-circle" size={24} />
      </span>
      <h2 className="m-0 font-serif text-headline-sm font-semibold">{copy.unavailableTitle}</h2>
      <p className="m-0 max-w-[520px] text-body text-ink-muted">{copy.unavailableBody}</p>
      <Link
        href={shopPath(locale, { kind: "appointments" })}
        className={buttonStyles({ size: "lg" })}
      >
        {copy.back}
      </Link>
    </section>
  );
}
