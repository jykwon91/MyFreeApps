import type { Href } from "expo-router";
import { RAID_SECTION_GROUPS, RAID_SECTION_PARAM, RAIDS_ENTRY_PATH } from "../constants/wowRaid";

/** One raid's screen; `showGroups` has it scroll to the leader's groups once it has loaded. */
export function raidHref(webId: string, showGroups: boolean): Href {
  const section = showGroups ? `?${RAID_SECTION_PARAM}=${RAID_SECTION_GROUPS}` : "";
  return `${RAIDS_ENTRY_PATH}/${encodeURIComponent(webId)}${section}` as Href;
}
