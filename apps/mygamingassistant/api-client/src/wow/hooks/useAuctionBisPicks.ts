import { useMemo } from "react";
import type { WowClassId } from "../data/classes";
import { LOAD_STATUS } from "../data/loadStatus";
import { GEAR_VIEW } from "../data/gear/gearViews";
import { useGearData } from "./useGearData";
import { computeBisPicks } from "../lib/auctionHouse/bisPicks";
import type { AuctionBisState } from "../types/auctionHouse/auctionBisState";
import type { GearSettings } from "../types/gearSettings";
import type { PlayerFaction } from "../types/worldMap";
import type { ProfessionSkill } from "../types/professionSkill";

/**
 * The top three items per slot for the player's class, spec and `level`, worked
 * out once the item list and gear data have loaded. With `enabled` false nothing is
 * requested or worked out; otherwise only recomputed when the class, spec, faction or level change.
 */
export function useAuctionBisPicks(
  enabled: boolean,
  classId: WowClassId,
  specId: string,
  faction: PlayerFaction,
  level: number,
  skills: readonly ProfessionSkill[] | null,
): AuctionBisState {
  const data = useGearData(enabled);
  return useMemo<AuctionBisState>(() => {
    if (!enabled) return { status: LOAD_STATUS.loading };
    if (data.status === LOAD_STATUS.ready) {
      const settings: GearSettings = { classId, specId, level, faction, view: GEAR_VIEW.preraid, includePvp: false };
      return { status: LOAD_STATUS.ready, picks: computeBisPicks(data.list.items, data.gear, settings, level, skills) };
    }
    if (data.status === LOAD_STATUS.error) return { status: LOAD_STATUS.error, retry: data.retry, retrying: data.retrying };
    return { status: LOAD_STATUS.loading };
  }, [enabled, data, classId, specId, faction, level, skills]);
}
