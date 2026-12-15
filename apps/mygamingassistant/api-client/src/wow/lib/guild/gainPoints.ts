/**
 * A gain in points of the wearer's best main stat, to one decimal: +0.7 for a small enchant. Anything
 * worth more than nothing shows at least 0.1, never "+0".
 */
export function gainPoints(raw: number): number {
  return Math.max(0.1, Math.round(raw * 10) / 10);
}
