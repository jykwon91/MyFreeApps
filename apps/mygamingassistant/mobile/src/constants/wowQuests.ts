import { QUEST_PAGE_COPY, QUESTS_COPY, QUESTS_NOTE } from "@mygamingassistant/api-client/wow/data/quests/questsCopy";
import { CLASSIC_TAG } from "@mygamingassistant/api-client/wow/data/provenance/provenanceTags";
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

/** The Quests screens' words: the shared quest page copy (the website says it too), and the phone's own. */
const THIS_QUEST = "This quest";

export const QUESTS_MESSAGES = {
  ...RETRY_MESSAGES,
  ...QUEST_PAGE_COPY,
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
  newInForever: QUESTS_COPY.newInForever,
  seenInGame: QUESTS_COPY.seenInGame,
  seen: "Seen",
  newMark: "New",
  searchQuests: "Search quests",
  questNumber: (id: number): string => `Quest #${id}`,
  rowLabel: (title: string, meta: string, marks: readonly string[]): string => [title, meta, ...marks].filter(Boolean).join(", "),
  classOnly: (classes: string): string => `${classes} only`,
  thisQuest: THIS_QUEST,
  chainStepLabel: (title: string, step: number, of: number, meta: string): string => `${title}, Step ${step} of ${of}, ${meta}`,
  thisQuestLabel: (title: string, step: number, of: number): string => `${THIS_QUEST}: ${title}, Step ${step} of ${of}`,
  chainMeta: (level: number, giver: string | null): string => `level ${level}${giver ? ` · from ${giver}` : ""}`,
} as const;

/** The About row's paragraphs (the phone's own: the website's Quests page has no source note), with the source tags between them, and the quests nobody has named yet. */
export function questsNoteParagraphs(unnamedNote: string | null) {
  return [
    [QUESTS_NOTE.clientBefore, { provenance: PROVENANCE.client }, QUESTS_NOTE.clientAfter, CLASSIC_TAG, QUESTS_NOTE.seenBefore, { provenance: PROVENANCE.seen }, QUESTS_NOTE.seenAfter],
    ...(unnamedNote ? [[unnamedNote] as const] : []),
  ] as const;
}
