import { GEAR_VIEW } from "@mygamingassistant/api-client/wow/data/gear/gearViews";
import { GEAR_PAGE_PATH } from "../constants/wowGear";

/** A link to part of a built page that the phone doesn't have: Best gear's "My lists" (`?view=mine`, in any order of the other settings). */
export function isUnbuiltWowHref(path: string, query: string): boolean {
  return path === GEAR_PAGE_PATH && new URLSearchParams(query).get("view") === GEAR_VIEW.mine;
}
