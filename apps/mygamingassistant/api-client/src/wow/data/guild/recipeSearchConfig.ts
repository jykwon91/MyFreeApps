/** The guild page's "Who can craft this?" search (GET /api/wow/guilds/{slug}/recipes?q=). */

/** The URL param holding the search, so a search can be shared or survive Back. */
export const RECIPE_SEARCH_PARAM = "recipe";
/** The backend's limits (``GUILD_RECIPE_QUERY_MIN_LENGTH`` / ``_MAX_LENGTH``). */
export const RECIPE_QUERY_MIN_LENGTH = 2;
export const RECIPE_QUERY_MAX_LENGTH = 60;
/** How the search box waits before searching. */
export const RECIPE_SEARCH_DEBOUNCE_MS = 300;
/** Placeholder rows while a search runs. */
export const RECIPE_SKELETON_ROWS = 3;
export const RECIPE_SEARCH_PROBLEM = "Couldn't search the guild's recipes.";
/** How many crafters a recipe card lists before the rest are folded away (the list is sorted best first). */
export const RECIPE_CRAFTERS_VISIBLE = 1;
export const RECIPE_CRAFTERS_COLLAPSE_LABEL = "Show fewer";

/** The words of the search, on the website and the phone. */
export const RECIPE_SEARCH_COPY = {
  heading: "Who can craft this?",
  searchLabel: "Search the guild's recipes",
  fieldLabel: "Recipe",
  placeholder: "e.g. Linen, Healing Potion",
  hint: `Type at least ${RECIPE_QUERY_MIN_LENGTH} letters. Gathering and fishing aren't searched.`,
  resultsLabel: "Matching recipes",
  knowsLabel: (recipeName: string) => `Who knows ${recipeName}`,
  none: (query: string) =>
    `Nobody in the guild knows a recipe matching "${query}" that we know of. We only see the recipes of members whose characters have been looked up.`,
  showMore: (hidden: number) => `Show ${hidden} more`,
  /** The phone's: what a search says while it runs, and when a count is read out for a search with nothing in it. */
  searching: "Searching…",
  noneShort: (query: string) => `No recipes matching "${query}"`,
  /** A search held back after a 429, with the wait in words ("42 seconds"). */
  held: (wait: string) => `Lots of searches from your network right now. Searching again in ${wait}.`,
  /** What a screen reader is told once, when a search is held back (the countdown itself is not read out). */
  heldAnnouncement: "Lots of searches from your network right now. Searches will resume shortly.",
  counter: (used: number, max: number) => `${used} / ${max}`,
  /** A link's search that was longer than the server takes, cut to its first characters. */
  cut: (max: number) => `That link's search was longer than ${max} characters, so only the first ${max} are searched.`,
  recipeBookProblem: "Recipe icons and links didn't load.",
} as const;

/** The server's limit on look-ups per network (``GUILD_RATE_LIMIT`` per ``GUILD_RATE_WINDOW_SECONDS``): the wait when a 429 names none. */
export const RECIPE_RATE_WINDOW_SECONDS = 60;
/** The longest a search is held back, whatever the server says. */
export const RECIPE_RATE_MAX_WAIT_SECONDS = 600;
export const RECIPE_RATE_LIMITED_STATUS = 429;
/** How often the wait after a 429 counts down. */
export const RECIPE_SEARCH_WAIT_TICK_MS = 1_000;
