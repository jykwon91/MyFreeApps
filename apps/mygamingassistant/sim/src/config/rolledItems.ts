/**
 * Items whose stats are rolled: a random suffix ("Councillor's Sash of Healing"). The Forever client
 * has no random-property table (wago.tools has none for its `wowf` build), so the stats come from
 * the member's armory, which prints every stat line of the item they actually wear.
 */

/** The client item data's refusal reasons (`backend/scripts/wow_sim_items/records.py`) that the armory's lines answer. */
export const ROLLED_STAT_REASONS: ReadonlySet<string> = new Set([
  "Its stats come from a random suffix, which the item list doesn't hold.",
  'A new Forever item with no stats or effects: probably a random suffix.',
]);

/**
 * A rolled item's id: this plus a hash of what it is, so the same item always has the same id and
 * no other item has it. Above every captured, client and benchmark item id (benchmark ones are
 * numbered from 9,500,000).
 */
export const ROLLED_ITEM_ID_BASE = 10_000_000;

/** Hex digits of the content hash taken into the id: 40 bits, well inside a safe integer. */
export const ROLLED_ITEM_HASH_DIGITS = 10;

/**
 * A base item's own line that is a plain stat ("+10 Hit Rating"), which the armory's lines replace.
 * Anything else it has (a proc, a Use, a shield's block value, a conditional bonus) stays.
 */
export const PLAIN_STAT_LINE = /^[+-]\d+ [A-Za-z ]+$/;
