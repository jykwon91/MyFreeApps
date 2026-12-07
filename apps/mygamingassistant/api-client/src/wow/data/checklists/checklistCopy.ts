function ticks(count: number): string {
  return count === 1 ? "1 tick" : `${count} ticks`;
}

/** What a checklist's Clear says it did. */
export const CHECKLIST_COPY = {
  cleared: (count: number): string => `Cleared ${ticks(count)}`,
  reset: (count: number): string => `Reset ${ticks(count)}`,
} as const;
