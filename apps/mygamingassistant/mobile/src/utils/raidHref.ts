import { RAID_GROUPS_ANCHOR } from "@mygamingassistant/api-client/wow/data/raidPage";
import type { Href } from "expo-router";
import { RAID_SECTION_PARAM, RAIDS_ENTRY_PATH } from "../constants/wowRaid";

/** One raid's screen; `showGroups` has it scroll to the leader's groups once it has loaded. */
export function raidHref(webId: string, showGroups: boolean): Href {
  const section = showGroups ? `?${RAID_SECTION_PARAM}=${RAID_GROUPS_ANCHOR}` : "";
  return `${RAIDS_ENTRY_PATH}/${encodeURIComponent(webId)}${section}` as Href;
}
