import type { BulkResult } from "@/domain/bulk";

import type { ApiBulkResult } from "../types";

/** The bulk answer (`results[]`, `succeeded`, `failed`); the counts follow the rows. */
export function mapBulkResult(api: ApiBulkResult): BulkResult {
  const results = api.results.map((row) => ({
    id: row.id,
    ok: row.ok,
    ...(row.code ? { code: row.code } : {}),
    ...(row.message ? { message: row.message } : {}),
  }));
  const succeeded = results.filter((row) => row.ok).length;
  return { results, succeeded, failed: results.length - succeeded };
}
