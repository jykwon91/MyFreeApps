import addonCore from "../../../../../addon/MGAHerbalists/Core.lua?raw";
import addonLua from "../../../../../addon/MGAHerbalists/MGAHerbalists.lua?raw";
import addonToc from "../../../../../addon/MGAHerbalists/MGAHerbalists.toc?raw";

/** The MGA Herbalists addon's folder in the download: `Interface\AddOns\MGAHerbalists`. */
export const HERBALISTS_ADDON_FOLDER = "MGAHerbalists";

export const HERBALISTS_ADDON_ZIP_NAME = "MGAHerbalists.zip";

/** The addon's files, from `apps/mygamingassistant/frontend/addon/MGAHerbalists`. */
export const HERBALISTS_ADDON_FILES: Readonly<Record<string, string>> = {
  "MGAHerbalists.toc": addonToc,
  "Core.lua": addonCore,
  "MGAHerbalists.lua": addonLua,
};
