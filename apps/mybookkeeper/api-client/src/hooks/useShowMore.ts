import { useState } from "react";

export interface ShowMore<T> {
  shown: T[];
  total: number;
  /** How many are showing: the count a "Showing X of Y" footer reports. */
  count: number;
  /** How many are still hidden: what "Show more (N left)" reports. */
  remaining: number;
  hasMore: boolean;
  showMore: () => void;
}

/** The first `pageSize` items, and a page more each time `showMore` is called. */
export function useShowMore<T>(items: readonly T[], pageSize: number): ShowMore<T> {
  const [limit, setLimit] = useState(pageSize);
  const shown = items.slice(0, limit);
  const remaining = Math.max(items.length - limit, 0);
  return { shown, total: items.length, count: shown.length, remaining, hasMore: remaining > 0, showMore: () => setLimit((current) => current + pageSize) };
}
