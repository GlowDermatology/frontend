/**
 * Analytics seam. Call `track` for a product event; today it does nothing. Package F4 gives it a
 * body (a batched same-origin beacon), so callers never change. Names are snake_case
 * (`search`, `search_suggestion_click`, `filter_apply`); props are flat and carry no personal data.
 */
export type TrackProps = Record<string, string | number | boolean | null>;

export function track(name: string, props?: TrackProps): void {
  void name;
  void props;
}
