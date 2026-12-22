import { GEAR_VIEW } from "@mygamingassistant/api-client/wow/data/gear/gearViews";
import { MAP_VIEW_FRAGMENT_KEY, WORLD_MAP_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/worldMap/mapMarks";
import { GUILD_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/guild/guildConfig";
import { GEAR_PAGE_PATH } from "../constants/wowGear";
import { isUnbuiltGuildLink } from "./guildPhoneTab";

/**
 * A link to part of a built page that the phone doesn't have: Best gear's "My lists" (`?view=mine`, in any order of the other settings),
 * a World Map view shared with its marks and route (`#view=…`), which the phone's map doesn't draw yet, and a guild link that names a tab
 * the phone doesn't have (Home, Who can craft?, Help each other).
 */
export function isUnbuiltWowHref(path: string, query: string, fragment: string): boolean {
  if (path === WORLD_MAP_PAGE_PATH) return new URLSearchParams(fragment).has(MAP_VIEW_FRAGMENT_KEY);
  if (path === GUILD_PAGE_PATH) return isUnbuiltGuildLink(new URLSearchParams(query));
  return path === GEAR_PAGE_PATH && new URLSearchParams(query).get("view") === GEAR_VIEW.mine;
}
