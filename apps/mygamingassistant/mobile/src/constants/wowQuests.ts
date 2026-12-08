import { QUESTS_NOTE } from "@mygamingassistant/api-client/wow/data/quests/questsCopy";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { RETRY_MESSAGES } from "./retry";

export { QUESTS_PATH } from "@mygamingassistant/api-client/wow/data/quests/questsConfig";
export const QUESTS_TITLE = "Quests";
export const QUEST_TITLE = "Quest";

export const QUESTS_TEST_ID = "wow-quests";
/** The list's pieces, which its loading outline draws under the same names. */
export const QUESTS_TEST_IDS = {
  search: "wow-quests-search",
  zone: "wow-quests-zone",
  filterBar: "wow-quests-filter-bar",
  count: "wow-quests-count",
  row: "wow-quests-row",
  filters: "wow-quests-filters",
  levelFields: "wow-quests-level-fields",
} as const;

export const QUEST_TEST_ID = "wow-quest";
/** The quest page's pieces, which its loading outline draws under the same names. */
export const QUEST_TEST_IDS = {
  title: "wow-quest-title",
  meta: "wow-quest-meta",
  chips: "wow-quest-chips",
  fact: "wow-quest-fact",
  chain: "wow-quest-chain",
  objective: "wow-quest-objective",
  reward: "wow-quest-reward",
  notFound: "wow-quest-not-found",
} as const;

/** Rows a loading outline draws, and the fact blocks on the quest page's. */
export const QUESTS_SKELETON_ROWS = 10;
export const QUEST_SKELETON_FACTS = 4;
export const QUEST_REWARD_ICON_SIZE = 24;
export const QUEST_ROW_TITLE_LINES = 2;
/** The room for "12." before a step of the quest line. */
export const QUEST_CHAIN_NUMBER_WIDTH = 32;
/** The count is read out once the typing has stopped for this long. */
export const QUESTS_COUNT_ANNOUNCE_DELAY_MS = 800;
/** The value the zone picker gives for "All zones". */
export const QUESTS_EVERY_ZONE = "";

/** The phone's own words for the Quests screens; those the website says too are in the shared copy. */
export const QUESTS_MESSAGES = {
  ...RETRY_MESSAGES,
  loading: "Loading quests",
  loadingQuest: "Loading the quest",
  loadError: "Couldn't load the quest list.",
  questLoadError: "Couldn't load this quest.",
  zone: "Zone",
  allZones: "All zones",
  side: "Faction",
  levelLegend: "Level",
  lowestLevel: "Lowest level",
  highestLevel: "Highest level",
  newInForever: "New in Forever",
  seenInGame: "Seen in game",
  seen: "Seen",
  newMark: "New",
  notFoundTitle: "Quest not found",
  notFoundMessage: "This quest isn't in our data yet. It may be a new Forever quest we haven't indexed.",
  searchQuests: "Search quests",
  unnamedTitle: (id: number): string => `Quest #${id}`,
  questNumber: (id: number): string => `Quest #${id}`,
  inGameFiles: "(in the Forever game files)",
  rowLabel: (title: string, meta: string, marks: readonly string[]): string => [title, meta, ...marks].filter(Boolean).join(", "),
  bothFactions: "Both factions",
  classOnly: (classes: string): string => `${classes} only`,
  itemStartsQuest: "(an item that starts the quest)",
  insideDungeon: "Inside the dungeon",
  thisQuest: "This quest",
  chainStepLabel: (title: string, meta: string): string => `${title}, ${meta}`,
  chainMeta: (level: number, giver: string | null): string => `level ${level}${giver ? ` · from ${giver}` : ""}`,
  viewDungeon: "View on the Dungeons page",
  noGiver: "Who gives this quest isn't in our data.",
  given: "Given by",
  sharing: "Sharing",
  chain: "Quest chain",
  objectives: "Objectives",
  rewards: "Rewards",
  handIn: "Hand in to",
  chooseOne: "Choose one of",
  alsoGet: "You also get",
  youGet: "You get",
} as const;

/** The About row's paragraphs: the website's words, with the source tags between them, and the quests nobody has named yet. */
export function questsNoteParagraphs(unnamedNote: string | null) {
  return [
    [QUESTS_NOTE.clientBefore, { provenance: PROVENANCE.client }, QUESTS_NOTE.clientAfter, { provenance: PROVENANCE.classic }, QUESTS_NOTE.seenBefore, { provenance: PROVENANCE.seen }, QUESTS_NOTE.seenAfter],
    ...(unnamedNote ? [[unnamedNote] as const] : []),
  ] as const;
}
