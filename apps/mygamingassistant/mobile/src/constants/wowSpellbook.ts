import { SPELLBOOK_COPY } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookCopy";
import { RETRY_MESSAGES } from "./retry";

/** The phone's own words for the Spellbook; those the website says too are in the shared copy. */
export const SPELLBOOK_MESSAGES = {
  loading: "Loading the spellbook",
  spellCount: (shown: number, total: number) => `${shown} of ${total} spells`,
  differentOnly: (count: number) => `${SPELLBOOK_COPY.differentOnly} (${count})`,
  tabOption: (name: string, count: number) => `${name} · ${count}`,
  levelChip: (level: number) => `${SPELLBOOK_COPY.levelLabel}: ${level}`,
  levelHint: (max: number) => `1 to ${max}. Leave empty for any level.`,
  aboutTitle: "Where this comes from",
  ...RETRY_MESSAGES,
} as const;

/** The filters kept in the sheet. */
export const SPELLBOOK_FILTER_KIND = { tab: "tab", different: "different", level: "level" } as const;
/** The spell tab chips' value for every tab: no tab's id is empty. */
export const EVERY_TAB_VALUE = "";

/** The screen's blocks, which its loading outline has too. */
export const SPELLBOOK_TEST_IDS = {
  classes: "wow-spellbook-classes",
  screen: "wow-spellbook",
  search: "spellbook-search",
  filters: "spellbook-filters",
  count: "spellbook-count",
  tabHeading: "spellbook-tab-heading",
  card: "spell-card",
  rank: "spell-rank",
  about: "spellbook-about",
} as const;

export const SPELL_ICON_SIZE = 32;
export const SPELLBOOK_SKELETON_CARDS = 4;
/** The spell count is read out once the typing has stopped for this long. */
export const SPELL_COUNT_ANNOUNCE_DELAY_MS = 800;
