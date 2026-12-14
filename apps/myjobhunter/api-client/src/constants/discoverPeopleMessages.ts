/** What a Discovery posting's People button and the panel it opens say. */
export const DISCOVER_PEOPLE_MESSAGES = {
  button: "People",
  opening: "Opening…",
  title: (companyName: string) => `People at ${companyName}`,
  failed: "I couldn't open the people at that company",
  close: "Close",
} as const;
