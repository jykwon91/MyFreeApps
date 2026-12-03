import type { EarnInstance } from "@/games/wow-forever/types/reputation/earnInstance";
import type { EarnKill } from "@/games/wow-forever/types/reputation/earnKill";
import type { EarnQuest } from "@/games/wow-forever/types/reputation/earnQuest";
import type { PlayerFaction } from "@/games/wow-forever/types/worldMap";

/** How a faction's standing is earned, per the Classic data: each side's top quests and creatures (and how many each side can use), and every instance. */
export interface FactionEarn {
  quests: readonly EarnQuest[];
  questCount: Readonly<Record<PlayerFaction, number>>;
  kills: readonly EarnKill[];
  killCount: Readonly<Record<PlayerFaction, number>>;
  instances: readonly EarnInstance[];
}
