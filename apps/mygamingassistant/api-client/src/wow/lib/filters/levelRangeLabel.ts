/** "Level 10 to 20", "Level 10 and up", "Level up to 20": a level range in words, for the chip of an active filter. */
export function levelRangeLabel(min: number | null, max: number | null): string {
  if (min !== null && max !== null) return `Level ${min} to ${max}`;
  return min !== null ? `Level ${min} and up` : `Level up to ${max}`;
}
