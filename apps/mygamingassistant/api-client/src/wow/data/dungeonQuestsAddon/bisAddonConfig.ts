import { BIS_LIST_PHASE, type BisListPhase } from "../bisLists/bisListPhases";

/** Your own BiS lists in the MGA Dungeon Quests addon: packed into its download from Best gear → My lists. */

/** What an item on a list is called in game ("Your pre-raid BiS: need"), by the list's phase. Never a raid name. */
export const BIS_ADDON_PHASE_TAGS: Readonly<Record<BisListPhase, string>> = {
  [BIS_LIST_PHASE.leveling]: "leveling list",
  [BIS_LIST_PHASE.preraid]: "pre-raid BiS",
  [BIS_LIST_PHASE.raid]: "BiS",
};

/** Ticked on the download card until this browser has packed lists: leveling gear is replaced every few levels. */
export const DEFAULT_BIS_ADDON_PHASES: readonly BisListPhase[] = [BIS_LIST_PHASE.preraid, BIS_LIST_PHASE.raid];

/** The lists this browser last packed into the addon, and when (`PackedBisLists`). */
export const PACKED_BIS_LISTS_STORAGE_KEY = "mga.wowForever.dungeonQuestsAddon.packedBisLists.v1";

/** Where to get a row's item when there's no gear page to say: not seen in the game files yet, or no such item. */
export const NO_ITEM_PAGE_PLACE = "Not known yet";
export const UNSEEN_ITEM_DETAIL = "It hasn't appeared in WoW Forever's game files yet, so where to get it isn't known.";
export const UNKNOWN_ITEM_DETAIL = "There's no item with this id in the game files.";

/** A reputation reward outside the gear list (bought from the faction's quartermaster): the standing it takes. */
export function reputationRewardDetail(rank: string): string {
  return `A reputation reward: it takes ${rank} standing.`;
}
