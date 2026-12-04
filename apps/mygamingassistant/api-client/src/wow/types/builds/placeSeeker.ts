import type { WowClassId } from "../../data/classes";
import type { PlayerFaction } from "../worldMap";

/** Who's looking for the item: it decides which vendors and quests count. */
export interface PlaceSeeker {
  faction: PlayerFaction;
  classId: WowClassId;
  level: number;
}
