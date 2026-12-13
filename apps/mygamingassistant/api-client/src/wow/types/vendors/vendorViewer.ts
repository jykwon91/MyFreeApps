import type { WowClassId } from "../../data/classes";
import type { PlayerFaction } from "../worldMap";

export interface VendorViewer {
  classId: WowClassId;
  specId: string;
  faction: PlayerFaction;
  level: number;
}
