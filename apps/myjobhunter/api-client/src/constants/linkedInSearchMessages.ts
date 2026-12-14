/** What the "Find on LinkedIn" panel says, on the website and the phone. */
export const LINKEDIN_SEARCH_MESSAGES = {
  heading: "Find on LinkedIn",
  hint: "Opens a LinkedIn people search. Change the words first if you like, then save who you find under People.",
  search: "Search",
  opening: "Opening…",
  searchFor: (label: string) => `Search LinkedIn: ${label}`,
  loading: "Loading LinkedIn searches",
  schoolsFailed: "I couldn't load your schools, so alumni searches are missing.",
  retry: "Reload schools",
  recruiters: "Recruiters",
  sameRole: "People in this role",
  engineeringManagers: "Engineering managers",
  alumni: (school: string) => `Alumni of ${school}`,
  everyone: "Everyone at the company",
} as const;
