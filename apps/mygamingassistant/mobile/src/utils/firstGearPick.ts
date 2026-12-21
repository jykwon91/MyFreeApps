import { GEAR_VIEW, isGearView } from "@mygamingassistant/api-client/wow/data/gear/gearViews";
import type { GearSettings } from "@mygamingassistant/api-client/wow/types/gearSettings";

/** The table a link's `view` asks Best gear to open on; nothing for a missing or unknown one, or "mine", which the phone doesn't have. */
export function firstGearPick(view: string | undefined): Partial<GearSettings> | undefined {
  return isGearView(view) && view !== GEAR_VIEW.mine ? { view } : undefined;
}
