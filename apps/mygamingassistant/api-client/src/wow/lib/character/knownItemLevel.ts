/** An item level worth saying; null for none (Blizzard answers 0 where it has none for Forever). */
export function knownItemLevel(level: number | null): number | null {
  return level ? level : null;
}
