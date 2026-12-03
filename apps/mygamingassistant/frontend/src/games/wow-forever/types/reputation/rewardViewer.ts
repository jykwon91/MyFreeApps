import type { WowClassId } from "@/games/wow-forever/data/classes";
import type { CraftingProfession } from "@/games/wow-forever/types/crafting";
import type { PlayerFaction } from "@/games/wow-forever/types/worldMap";

/** Who is looking: what decides each reward's tag and which side's rewards are shown. */
export interface RewardViewer {
  classId: WowClassId;
  faction: PlayerFaction;
  professions: readonly CraftingProfession[];
}
