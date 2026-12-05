import type { SpellbookChange } from "../../types/spellbook/spellbookChange";

/** The words the Spellbook shows, on the website and the phone. */
export const SPELLBOOK_COPY = {
  title: "Spellbook",
  subtitle: "Every spell a class can train in Forever: ranks, learn levels, costs, tooltips and what changed from Classic.",
  pickClass: "Pick a class to see its spells.",
  unknownClass: (name: string) => `There's no class called "${name}". Pick one above.`,
  loadError: "Couldn't load the spellbook.",
  searchLabel: "Search",
  searchPlaceholder: "Spell name, or a word from its tooltip",
  levelLabel: "Your level",
  tabGroupLabel: "Spell tab",
  allTabs: "All tabs",
  differentOnly: "Only different from Classic",
  resetFilters: "Reset filters",
  empty: "No spells match these filters.",
  levelNote: (level: number) =>
    `Showing spells with a rank you can learn by level ${level}. Talent spells open in the talent tree, so they're left out.`,
  showRanks: (count: number) => `Show all ${count} ranks`,
  hideRanks: "Hide ranks",
  talentTag: "Talent",
  passive: "Passive",
  racesOnly: (races: readonly string[]) => `${races.join(", ")} only`,
  unnamedRace: (race: number) => `Race ${race}`,
  from: "From",
  opensInTalentTree: "Opens in the talent tree",
  rankCount: (count: number) => `${count} ranks`,
  level: (level: number) => `Level ${level}`,
  levelUnknown: "Level unknown",
  rankChanged: "Changed in Forever",
  changeLink: (change: string) => `${change} — see what changed`,
  talentLink: "From a talent — open it in the calculator",
  downrankLink: "Which rank to cast? Downrank calculator",
  talentPoint: "Talent point",
  trainerCost: (price: string) => `Trainer: ${price}`,
  freeCost: "free",
  fromQuest: "From a quest",
  fromBook: "From a book",
  noTooltip: "This rank's tooltip has numbers we can't read from the game files yet.",
  noteClient: (clientBuild: string) =>
    `Spell names, ranks, learn levels, icons and tooltips are read from the WoW Forever client (build ${clientBuild}), server hotfixes included. Tooltip numbers are base values, before gear and talents.`,
  noteClassic:
    "Trainer costs and which spells come from a quest or a book are Classic data and may differ in Forever; each one carries its own tag. A tooltip with numbers we can't read from the files yet is left blank rather than guessed. \"Different from Classic\" marks a spell whose text, level or ranks Forever changed, or a spell new in Forever.",
} as const;

export const CHANGE_LABEL: Readonly<Record<SpellbookChange, string>> = {
  changed: "Different from Classic",
  new: "New in Forever",
};
