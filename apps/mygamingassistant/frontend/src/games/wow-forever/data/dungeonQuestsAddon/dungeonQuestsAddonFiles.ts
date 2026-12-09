import addonBis from "../../../../../addon/MGADungeonQuests/Bis.lua?raw";
import addonBisLists from "../../../../../addon/MGADungeonQuests/BisLists.lua?raw";
import addonOwned from "../../../../../addon/MGADungeonQuests/Owned.lua?raw";
import addonTierZero from "../../../../../addon/MGADungeonQuests/TierZero.lua?raw";
import addonData from "../../../../../addon/MGADungeonQuests/Data.lua?raw";
import addonLua from "../../../../../addon/MGADungeonQuests/MGADungeonQuests.lua?raw";
import addonToc from "../../../../../addon/MGADungeonQuests/MGADungeonQuests.toc?raw";
import addonTurnIns from "../../../../../addon/MGADungeonQuests/TurnIns.lua?raw";

/** The MGA Dungeon Quests addon's folder in the download: `Interface\AddOns\MGADungeonQuests`. */
export const DUNGEON_QUESTS_ADDON_FOLDER = "MGADungeonQuests";

export const DUNGEON_QUESTS_ADDON_ZIP_NAME = "MGADungeonQuests.zip";

/** The file the download fills with the player's ticked BiS lists (the repo's copy has none). */
export const DUNGEON_QUESTS_ADDON_BIS_FILE = "BisLists.lua";

/** The addon's files, from `apps/mygamingassistant/frontend/addon/MGADungeonQuests` (`Data.lua` is generated from the dungeon pages, `TurnIns.lua` from the quest pages). */
export const DUNGEON_QUESTS_ADDON_FILES: Readonly<Record<string, string>> = {
  "MGADungeonQuests.toc": addonToc,
  "Data.lua": addonData,
  [DUNGEON_QUESTS_ADDON_BIS_FILE]: addonBisLists,
  "TurnIns.lua": addonTurnIns,
  "MGADungeonQuests.lua": addonLua,
  "Owned.lua": addonOwned,
  "TierZero.lua": addonTierZero,
  "Bis.lua": addonBis,
};
