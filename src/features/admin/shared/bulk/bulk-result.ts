import type { BulkItemResult, BulkResult } from "@/domain/bulk";

/**
 * What the result toast of a bulk action says, pure: all rows changed (success), some (warning),
 * none (danger), and the rows that failed with their reasons (for the details dialog).
 */
export type BulkOutcome = "all" | "partial" | "none";

export interface BulkSummary {
  outcome: BulkOutcome;
  succeeded: number;
  failed: number;
  failures: BulkItemResult[];
  /** Ids of the rows that did change. */
  changedIds: number[];
}

export function summarizeBulk(result: BulkResult): BulkSummary {
  const failures = result.results.filter((row) => !row.ok);
  const changedIds = result.results.filter((row) => row.ok).map((row) => row.id);
  const succeeded = changedIds.length;
  const failed = failures.length;
  const outcome: BulkOutcome = failed === 0 ? "all" : succeeded === 0 ? "none" : "partial";
  return { outcome, succeeded, failed, failures, changedIds };
}

export function bulkTone(outcome: BulkOutcome): "success" | "warning" | "danger" {
  return outcome === "all" ? "success" : outcome === "partial" ? "warning" : "danger";
}
