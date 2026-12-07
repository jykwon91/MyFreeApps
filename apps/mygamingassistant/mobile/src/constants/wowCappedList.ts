/** How many rows a long list shows before "Show all". */
export const CAPPED_LIST_PREVIEW = 20;

export const CAPPED_LIST_MESSAGES = {
  showAll: (count: string) => `Show all ${count}`,
  showAllNamed: (count: string, noun: string) => `Show all ${count} ${noun}`,
  showingAll: (count: string, noun: string) => `Showing all ${count} ${noun}`,
} as const;
