import { ITEM_SLOTS } from "../itemSlots";

/** The most a "hit % from your other gear" can be. */
export const MAX_HIT_PCT = 100;

/** The longest tooltip text the reader takes. */
export const MAX_TOOLTIP_TEXT_CHARS = 4000;

/** "Other" and the cosmetic slots never hold an item from the list, so the search's slot filter leaves them out. */
export const ITEM_SEARCH_FILTER_SLOTS = ITEM_SLOTS.filter((s) => s !== "other" && s !== "shirt" && s !== "tabard");
