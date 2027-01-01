/** What only the phone says about the "Find on LinkedIn" searches and the connections at a company. */
export const PHONE_LINKEDIN_MESSAGES = {
  skeletonRows: 4,
  /** Wide enough for "Search" and for "Opening…" with its spinner, so the words field beside it keeps its width. */
  searchButtonMinWidth: 128,
  searchHint: "Opens LinkedIn people search",
  goneConnection: "That connection is no longer in your imported list.",
  profileHint: "Opens their LinkedIn profile",
  showAllHint: "Shows every connection at this company",
} as const;
