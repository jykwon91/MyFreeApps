import type { WowClassId } from "../../data/classes";
import type { GatheringMapSpot } from "./gatheringMapSpot";
import type { Rare } from "../rares/rare";
import type { PlayerFaction } from "../worldMap";

/** Who the layers are drawn for. */
export interface LayerContext {
  faction: PlayerFaction;
  classId: WowClassId;
  level: number | null;
  /** The Gathering layers' spots; null until that file has loaded. */
  gathering: readonly GatheringMapSpot[] | null;
  /** The Rares layer's rares; null until their files have loaded. */
  rares: readonly Rare[] | null;
}
