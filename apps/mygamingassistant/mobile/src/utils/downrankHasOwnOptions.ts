import type { DownrankSettings } from "@mygamingassistant/api-client/wow/types/downrank/downrankSettings";

/** Whether any of the settings under "More options" is something other than its default. */
export function downrankHasOwnOptions({ talentPct, manaPct, lowLevelPenalty }: DownrankSettings): boolean {
  return talentPct > 0 || manaPct > 0 || !lowLevelPenalty;
}
