import { BEFORE_YOU_GO_COPY, DUNGEON_QUESTS_EMPTY, DUNGEONS_PAGE_PATH, FOREVER_DUNGEON_COPY, FOREVER_DUNGEON_QUESTS_COPY } from "@mygamingassistant/api-client/wow/data/dungeons/dungeonPageConfig";
import { FACTION_NAME } from "@mygamingassistant/api-client/wow/data/factionNames";
import { FACTION, type PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { RETRY_MESSAGES } from "./retry";

export { DUNGEONS_PAGE_PATH };
export const DUNGEONS_TITLE = "Dungeons";
export const DUNGEON_TITLE = "Dungeon";

export const DUNGEONS_TEST_ID = "wow-dungeons";
export const DUNGEON_TEST_ID = "wow-dungeon";
/** The list's and the page's pieces, which their loading outlines draw under the same names. */
export const DUNGEON_TEST_IDS = {
  row: "wow-dungeon-row",
  newTag: "wow-dungeon-new",
  header: "wow-dungeon-header",
  fact: "wow-dungeon-fact",
  where: "wow-dungeon-where",
  zone: "wow-dungeon-zone",
  flight: "wow-dungeon-flight",
  door: "wow-dungeon-door",
  factionBar: "wow-dungeon-faction",
  beforeYouGo: "wow-dungeon-before-you-go",
  battleNet: "wow-dungeon-battle-net",
  line: "wow-dungeon-quest-line",
  step: "wow-dungeon-step",
  quests: "wow-dungeon-quests",
  quest: "wow-dungeon-quest",
  bosses: "wow-dungeon-bosses",
  boss: "wow-dungeon-boss",
  bossPart: "wow-dungeon-boss-part",
  loot: "wow-dungeon-loot",
  notFound: "wow-dungeon-not-found",
} as const;

/** Rows a loading outline draws, and the pieces of the dungeon page's. */
export const DUNGEONS_SKELETON_ROWS = 8;
export const DUNGEON_SKELETON = { facts: 4, flights: 2, doors: 2, lines: 2, steps: 3, bosses: 3 } as const;
export const DUNGEON_LOOT_ICON_SIZE = 24;
export const DUNGEON_ROW_TITLE_LINES = 2;
/** What a tick says is read once the taps stop, as on every checklist; the faction change after this long. */
export const DUNGEON_FACTION_ANNOUNCE_DELAY_MS = 400;

/**
 * The completed quests of the selected character, kept in the cache folder (out of backups, rebuilt by the next answer) so a
 * cold start with no connection still ticks the done quest lines. One character at a time, as the saved sheet.
 */
export const SAVED_QUESTS_FILE = "wow-saved-completed-quests.json";
export const SAVED_QUESTS_KEY = "mga.wowForever.character.savedCompletedQuests";
export const SAVED_QUESTS_VERSION = 1;
/** The most the entry may take in the file, escaping included (about 5,000 quests exist; a character that has done them all takes about 50,000). */
export const SAVED_QUESTS_MAX_CHARS = 150_000;

export const DUNGEON_FACTION_SEGMENTS: readonly { value: PlayerFaction; label: string }[] = [
  { value: FACTION.alliance, label: FACTION_NAME[FACTION.alliance] },
  { value: FACTION.horde, label: FACTION_NAME[FACTION.horde] },
];

/** The phone's own words for the Dungeons screens; those the website says too are in the shared copy. */
export const DUNGEONS_MESSAGES = {
  ...RETRY_MESSAGES,
  loading: "Loading dungeons",
  loadingDungeon: "Loading the dungeon",
  loadError: "Couldn't load the dungeons.",
  dungeonLoadError: "Couldn't load this dungeon.",
  notFoundTitle: "Dungeon not found",
  notFoundMessage: "We don't have a dungeon at this address.",
  seeEvery: "See every dungeon",
  alsoCalled: (aliases: readonly string[]): string => `Also called ${aliases.join(", ")}`,
  newInForever: FOREVER_DUNGEON_COPY.tag,
  rowLabel: (name: string, aliases: readonly string[], facts: string, isNew: boolean): string =>
    [aliases.length > 0 ? `${name}, also called ${aliases.join(", ")}` : name, isNew ? FOREVER_DUNGEON_COPY.tag : "", facts].filter(Boolean).join(", "),
  when: "When you can go",
  where: "Where it is",
  recommendedLevel: "Recommended level",
  lowestLevel: "Lowest level to go in",
  groupSize: "Group size",
  key: "Key or attunement to go in",
  lockedDoors: "Locked doors inside open with",
  notKnown: FOREVER_DUNGEON_COPY.notKnown,
  noPlace: FOREVER_DUNGEON_COPY.noPlace,
  areaOnly: FOREVER_DUNGEON_COPY.areaOnly,
  flightHeading: "Nearest flight path, as the crow flies",
  levelText: (level: number): string => `Level ${level}`,
  questsFor: "Quests for",
  factionAnnounce: (faction: string): string => `Showing quests for ${faction}`,
  quests: "Quests",
  questsSummary: (count: number, faction: string): string => `${count} ${count === 1 ? "quest" : "quests"} for ${faction}`,
  questsEmpty: DUNGEON_QUESTS_EMPTY,
  foreverQuests: FOREVER_DUNGEON_QUESTS_COPY,
  everyQuestInFiles: "Every quest here is in the Forever game files",
  bosses: "Bosses",
  drops: "Drops",
  bossTitle: (order: number, name: string): string => `${order}. ${name}`,
  bossDrops: (count: number): string => (count === 1 ? "1 drop" : `${count} drops`),
  dropChance: "drop chance",
  foreverBossesHeading: (count: string): string => `${count}, in the game's list order`,
} as const;

/** The "Before you go" section's phone wording: the website's, with "this browser" said as "this phone". */
export const BEFORE_YOU_GO_MESSAGES = {
  ...BEFORE_YOU_GO_COPY,
  ticksHint: "Tick each quest as you finish it to see where you are. Ticks are saved on this phone and show on every dungeon page.",
  battleNetHint: "Done on Battle.net. Can't be unticked here.",
  nextChip: "Next",
  insideDungeon: "inside the dungeon",
  stepLabel: (step: number, of: number, title: string): string => `Step ${step} of ${of}, ${title}`,
  stepLinkLabel: (title: string, meta: string): string => (meta ? `${title}, ${meta}` : title),
  /** Read after a tick: where the line goes next. */
  stepTicked: (step: number, next: string | null): string => (next ? `Step ${step} done. Next: ${next}` : `Step ${step} done. All done.`),
  stepUnticked: (step: number): string => `Step ${step} not done.`,
  nextStep: (step: number, of: number, title: string): string => `step ${step} of ${of}, ${title}`,
  pullFailed: "Couldn't check Battle.net for quests you've done.",
  battleNetSavedLoading: (name: string, when: string): string => `Checking Battle.net. Meanwhile, showing the quests ${name} had completed as of ${when}.`,
  battleNetSavedError: (name: string, when: string): string => `Couldn't check ${name}'s quests on Battle.net. Showing what was saved as of ${when}.`,
  battleNetErrorOwn: (name: string | null): string => `Couldn't check ${name ?? "your character"}'s quests on Battle.net. Showing your own ticks.`,
  battleNetNotFound: (name: string): string => `Blizzard can't find ${name}.`,
  checkAgain: "Check again",
  checkingAgain: "Checking…",
  clearUndo: "Undo",
  clearUndoHint: "Puts the ticks back",
} as const;
