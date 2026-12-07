"use client";

import { useEffect, useState } from "react";

import { nasiyaEligibility } from "@/data/shop/commerce.actions";
import type { NasiyaEligibilityResult } from "@/domain/uzum-nasiya";
import type { Locale } from "@/lib/i18n/locales";

import { runShopAction } from "../shared/action-client";
import { nasiyaFailure } from "./provider-limits";

/**
 * Uzum Nasiya eligibility (`GET me/uzum-nasiya/eligibility/`), asked while
 * `enabled` (the customer selected Nasiya) and again on every `check()` — the
 * "I’ve finished — check again" button after registering. The last answer is
 * kept while it is re-asked; `loading` is true until the newest request
 * lands. Each call asks Nasiya, so nothing here runs without a selection.
 */
export function useNasiyaEligibility(
  locale: Locale,
  enabled: boolean,
): {
  result: NasiyaEligibilityResult | null;
  loading: boolean;
  check: () => void;
} {
  const [attempt, setAttempt] = useState(1);
  const [answer, setAnswer] = useState<{ attempt: number; result: NasiyaEligibilityResult } | null>(
    null,
  );

  useEffect(() => {
    if (!enabled) return;
    let current = true;
    void runShopAction(locale, (csrf) => nasiyaEligibility({ locale, csrf })).then((result) => {
      if (current) {
        setAnswer({ attempt, result: result.ok ? result : nasiyaFailure(result, locale) });
      }
    });
    return () => {
      current = false;
    };
  }, [enabled, attempt, locale]);

  return {
    result: answer?.result ?? null,
    loading: enabled && answer?.attempt !== attempt,
    check: () => setAttempt((value) => value + 1),
  };
}
