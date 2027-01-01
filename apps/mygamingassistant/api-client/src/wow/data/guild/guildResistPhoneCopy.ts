const GUILD_RESIST_VIEW_LABEL = "Show";

/** The phone's Resistance fights view's words that the website doesn't say (what the website says is in `guildResistConfig`). */
export const GUILD_RESIST_PHONE_COPY = {
  /** What the two views' chips are called as a group, and the first view's name (the second is the website's heading). */
  viewLabel: GUILD_RESIST_VIEW_LABEL,
  upgrades: "Upgrades",
  viewAccessibility: (label: string) => `${GUILD_RESIST_VIEW_LABEL} ${label}`,
  schoolAccessibility: (group: string, school: string) => `${group} ${school}`,
  /** The website's intro points at the cards above it; here the view stands alone. */
  intro: (level: number) =>
    `Upgrades leave resistance out. These are the crafts that raise a level ${level} member's resistance, simulated in one boss fight: best and 2nd best per slot.`,
  loadingFight: "Loading the boss fight",
  problem: "Couldn't load the boss fight.",
  /** The simulation is where the fights' results come from, so there are no quick picks to fall back on. */
  simProblem: "Couldn't load the simulation results the resistance fights come from.",
  /** A link asked for PvP with this view, which is PvE only. */
  pveOnly: "Resistance fights are PvE only, so these are PvE results.",
  /** A link named a school with no fight. */
  unknownSchool: (named: string, shown: string) => `There's no resistance fight for "${named}". Showing ${shown}.`,
  /** The Filters link's spoken hint where there is no score or level to set. */
  filtersHint: "Opens the member filters",
  /** The spoken form of "Fire resistance 0 → 10", which a reader would say as an arrow. */
  resistanceSpoken: (school: string, worn: number, after: number) => `${school} resistance ${worn} to ${after}`,
  resultsCount: (school: string, count: number) => `${school}: ${count} resistance ${count === 1 ? "upgrade" : "upgrades"}`,
  /** The member picked under "Help for" is below the level every fight is judged at. */
  notLevelCap: (name: string, level: number) => `${name} isn't level ${level}, so there are no resistance fights for them.`,
} as const;
