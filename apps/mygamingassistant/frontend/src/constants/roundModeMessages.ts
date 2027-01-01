/** Round mode when the utility chips or the loadout hide every pinned lineup. */
export const ROUND_MODE_HIDDEN_PINS = {
  heading: (count: number) => `None of your ${count} ${count === 1 ? "pin matches" : "pins match"} your filters.`,
  loadoutLine: (loadout: string[]) => `Your loadout (${loadout.join(", ")}) narrows what shows.`,
  clearLoadout: "Clear loadout",
  clearFilters: "Clear filters",
} as const;
