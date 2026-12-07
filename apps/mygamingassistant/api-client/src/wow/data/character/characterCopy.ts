import type { SlotContent } from "../../types/character/slotContent";

const EMPTY_SLOT: Readonly<Record<Exclude<SlotContent["kind"], "item">, string>> = {
  empty: "Empty",
  two_hand: "Two-hand weapon equipped",
};

/** The character page's wording, the same on the website and the phone except where a name says otherwise. */
export const CHARACTER_COPY = {
  title: "Your character",
  lookupPrompt: "Type your character's first name and surname to see them in their gear.",
  lookupLabel: "Character name (first name and surname)",
  lookupPlaceholder: "Jason Kwon",
  lookUp: "Look up",
  lookingUp: "Looking up…",
  recent: "Looked up before",
  useForPages: "Use for MGA's pages",
  usedByPages: "MGA's pages use this character",
  /** What using the character does, on the website. */
  useNote:
    "“Use for MGA's pages” sets your faction, class and level on the map, gear, food and trainer pages, and lets the Auction house compare items with this character's gear.",
  /** The same, on the phone, which has none of those pages yet. */
  usePhoneNote: "Pages that ask for your faction, class or level start from this character's, and follow it as it levels.",
  levelLine: (level: number, race: string, className: string) => `Level ${level} ${race} ${className}`,
  itemLevel: (itemLevel: number) => `item level ${itemLevel}`,
  itemLevelLine: (itemLevel: number) => `Item level ${itemLevel}`,
  shortItemLevel: (itemLevel: number) => `ilvl ${itemLevel}`,
  /** Read after a bonus beside a stat. */
  bonusFrom: "from gear, talents and buffs",
  lastLogOut: (when: string) => `From their last log out, ${when}`,
  renderAlt: (name: string) => `${name} in their current gear`,
  noRender: "Blizzard has no picture of this character yet.",
  sections: {
    gear: "Gear",
    stats: "Stats",
    professions: "Professions",
    reputation: "Reputation",
    talents: "Talents",
    dungeons: "Dungeons",
    pvp: "PvP",
    collections: "Collections",
  },
  emptySlot: EMPTY_SLOT,
  repairSoon: "Repair soon",
  gearNote: "Stats are the ones each item rolled, from Blizzard. Tap an item for its full tooltip.",
  statsNote: "Totals include gear, talents and any buffs they had when they logged out. Green is what those add.",
  noStats: "Blizzard doesn't have this character's stats yet. Log in and out once, then look again.",
  mainProfessions: "Main professions",
  secondaryProfessions: "Secondary",
  professionGuide: (profession: string, skill: number) => `${profession} guide from ${skill}`,
  loadingRecipes: (profession: string) => `Loading the ${profession} recipes`,
  recipesFailed: (profession: string) => `Couldn't load the ${profession} recipes.`,
  talentTreesFailed: "Couldn't load the talent trees.",
  noPointsInSet: "No points spent in this set yet.",
  unspentPoints: (points: string) => `${points} not spent yet.`,
  unknownTalents: (talents: string) => `${talents} in our copy of the trees yet.`,
  talentsNote: "Talents as they were when the character last logged out.",
  talentHint: "Tap a talent to see what it does.",
  talentCalculator: "Open in the talent calculator",
  dungeonRuns: "Dungeon runs (Blizzard count):",
  fitsNow: "Fits you now",
  pvpRank: "Rank",
  pvpKills: "Honorable kills",
  pvpDeaths: "Deaths in PvP",
  mounts: "Mounts",
  pets: "Pets",
} as const;
