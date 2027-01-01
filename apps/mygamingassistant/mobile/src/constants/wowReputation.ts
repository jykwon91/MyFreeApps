import { REPUTATION_NOTE } from "@mygamingassistant/api-client/wow/data/reputation/reputationNote";
import { CLASSIC_TAG } from "@mygamingassistant/api-client/wow/data/provenance/provenanceTags";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { REPUTATION_TEXT } from "@mygamingassistant/api-client/wow/data/reputation/reputationConfig";
import { REWARD_SHOW, type RewardShow } from "@mygamingassistant/api-client/wow/types/reputation/rewardShow";
import { RETRY_MESSAGES } from "./retry";

export { REPUTATION_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/reputation/reputationConfig";
export const REPUTATION_TITLE = REPUTATION_TEXT.title;

export const REPUTATION_TEST_ID = "wow-reputation";
/** The screen's pieces, which its loading outline draws under the same names. */
export const REPUTATION_TEST_IDS = {
  filters: "wow-reputation-filters",
  count: "wow-reputation-count",
  directionsSkeleton: "wow-reputation-directions-skeleton",
  faction: "wow-reputation-faction",
  earn: "wow-reputation-earn",
  reward: "wow-reputation-reward",
  fit: "wow-reputation-fit",
  standing: "wow-reputation-standing",
  vendor: "wow-reputation-vendor",
  quests: "wow-reputation-quests",
  noSource: "wow-reputation-no-source",
  empty: "wow-reputation-empty",
} as const;

export const REPUTATION_ROWS_PER_SKELETON_CARD = 3;
export const REWARD_ICON_SIZE = 32;
/** The value the faction picker gives for "Every faction". */
export const REPUTATION_EVERY_FACTION = "";
/** The count is read out once the changes have stopped for this long. */
export const REPUTATION_COUNT_ANNOUNCE_DELAY_MS = 800;

/** The "Show" filter's choices, in the website's order. */
export const REWARD_SHOW_ORDER: readonly RewardShow[] = [REWARD_SHOW.mine, REWARD_SHOW.class, REWARD_SHOW.profession, REWARD_SHOW.general, REWARD_SHOW.all];

/** The phone's own words for the Reputation screen; those the website says too are in the shared copy. */
export const REPUTATION_MESSAGES = {
  ...RETRY_MESSAGES,
  loading: "Loading reputation rewards",
  loadError: REPUTATION_TEXT.loadError,
  professions: "Your professions",
  show: "Show",
  faction: "Faction",
  everyFaction: "Every faction",
  earnTitle: "How to earn it",
  instances: "Instances",
  soldBy: "Sold by",
  questReward: "Quest reward",
  teaches: "Teaches",
  rewards: (count: number): string => `${count} ${count === 1 ? "reward" : "rewards"}`,
  rewardsNoun: "rewards",
  fitLabel: (label: string, reason: string): string => `${label}: ${reason}`,
} as const;

/** The About row's paragraphs: the website's words with the source tags between them (the "No Forever source" tag needs its evidence line, so it sits on each reward's vendors instead). */
export function reputationNoteParagraphs() {
  return [
    [REPUTATION_NOTE.clientBefore, { provenance: PROVENANCE.client }, `${REPUTATION_NOTE.vendorBefore}${REPUTATION_NOTE.classicBefore}`, CLASSIC_TAG, REPUTATION_NOTE.classicAfter],
    [REPUTATION_NOTE.tags],
    [REPUTATION_NOTE.prices],
  ] as const;
}
