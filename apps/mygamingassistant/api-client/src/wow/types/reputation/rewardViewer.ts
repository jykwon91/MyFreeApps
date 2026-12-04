import type { WowClassId } from "../../data/classes";
import type { CraftingProfession } from "../crafting";
import type { PlayerFaction } from "../worldMap";

/** Who is looking: what decides each reward's tag and which side's rewards are shown. */
export interface RewardViewer {
  classId: WowClassId;
  faction: PlayerFaction;
  professions: readonly CraftingProfession[];
}
