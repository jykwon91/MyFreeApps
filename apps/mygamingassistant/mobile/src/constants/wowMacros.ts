import { MACRO_MAX_LENGTH } from "@mygamingassistant/api-client/wow/data/macros/macroMaxLength";
import { MOB_NAME_MAX_LENGTH, TAG_DEFAULT_SPELL, TAG_MAX_MOBS } from "@mygamingassistant/api-client/wow/data/macros/tagMacro";
import type { TagMacroDraft } from "../types/TagMacroDraft";

/** The Macros screen's three lists, in the switch's order. */
export const MACROS_VIEWS = ["class", "hover", "tag"] as const;
/** The list shown when the address names none. */
export const DEFAULT_MACROS_VIEW = "class";
/** The route parameter that says which list is showing. */
export const MACROS_VIEW_PARAM = "view";

/** The phone's own words for Macros; those the website says too are in the shared copy. */
export const MACRO_MESSAGES = {
  viewLabel: "Show",
  views: { class: "By class", hover: "Hover-cast", tag: "Tag a mob" },
  /** In place of the website's step: the phone isn't the computer the game is on. */
  pasteStep: "Press Copy, or Share to send it to your computer, then paste it into the big text box.",
  close: "Close",
  aboutTitle: "Where this comes from",
  macroCount: (count: number) => (count === 1 ? "1 macro" : `${count} macros`),
  meta: (length: number, areNamesChecked: boolean) =>
    `${length} / ${MACRO_MAX_LENGTH} characters${areNamesChecked ? " · names checked" : ""}`,
  namesMissing: (names: readonly string[]) => `Not in the game files: ${names.join(", ")}`,
  fieldLength: (length: number, max: number) => `${length} / ${max}`,
  mobCount: (count: number) => `${count} of ${TAG_MAX_MOBS} names`,
  extraMobs: `Only the first ${TAG_MAX_MOBS} are used.`,
  cutMob: `A name is cut off after ${MOB_NAME_MAX_LENGTH} characters.`,
} as const;

export const EMPTY_TAG_MACRO_DRAFT: TagMacroDraft = { names: "", spell: TAG_DEFAULT_SPELL, skull: false };

export const MACROS_TEST_ID = "wow-macros";
export const MACRO_CARD_TEST_ID = "macro-card";
export const MACRO_TEXT_TEST_ID = "macro-text";
export const MACRO_CLASS_ICON_SIZE = 24;
/** The too-long warning's length changes with every letter; it's read out once the typing stops. */
export const MACRO_WARNING_ANNOUNCE_DELAY_MS = 800;
