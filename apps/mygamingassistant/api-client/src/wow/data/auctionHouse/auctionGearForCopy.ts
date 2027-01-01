/** Copy for the Auction house's on-page "Gear for" card (class picker + top picks). */
export const GEAR_FOR_COPY = {
  label: "Gear for",
  anyClass: "Any class",
  you: "(you)",
  level: "Level",
  levelHint: "A level from 1 to 60",
  loadingPicks: "Loading top picks",
} as const;

/** Under the level box: what a level is, and what an empty box means. */
export function bisLevelHint(playerLevel: number): string {
  return `${GEAR_FOR_COPY.levelHint}. Empty: your level, ${playerLevel}.`;
}
