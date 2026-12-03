import type { WowClassId } from "@/games/wow-forever/data/classes";
import type { PlayerFaction } from "@/games/wow-forever/types/worldMap";

/** Who's looking for the item: it decides which vendors and quests count. */
export interface PlaceSeeker {
  faction: PlayerFaction;
  classId: WowClassId;
  level: number;
}
