import addonLua from "../../../addon/MGADungeonQuests/MGADungeonQuests.lua?raw";
import ownedLua from "../../../addon/MGADungeonQuests/Owned.lua?raw";
import tierZeroLua from "../../../addon/MGADungeonQuests/TierZero.lua?raw";
import bisLua from "../../../addon/MGADungeonQuests/Bis.lua?raw";

/** MGA Dungeon Quests' code files as `runAddonLua` chunks, in the toc's order after its data files. */
export const DUNGEON_QUESTS_ADDON_CODE: readonly [string, string][] = [
  ["MGADungeonQuests.lua", addonLua],
  ["Owned.lua", ownedLua],
  ["TierZero.lua", tierZeroLua],
  ["Bis.lua", bisLua],
];
