import type { WowClassId } from "@/games/wow-forever/data/classes";
import type { ItemQuality } from "@/games/wow-forever/data/itemSlots";
import type { ReputationRewardQuest } from "@/games/wow-forever/types/reputation/reputationRewardQuest";
import type { ReputationTeaches } from "@/games/wow-forever/types/reputation/reputationTeaches";
import type { ReputationVendor } from "@/games/wow-forever/types/reputation/reputationVendor";
import type { Faction } from "@/games/wow-forever/types/worldMap";

/** One item that asks for a standing with a faction. */
export interface ReputationReward {
  id: number;
  name: string;
  quality: ItemQuality;
  factionId: number;
  /** "Honored". */
  rank: string;
  /** 0 = Hated … 7 = Exalted. */
  rankIndex: number;
  /** The client's item class (9 = recipe, 4 = armor, 2 = weapon, 0 = consumable, 1 = bag…). */
  itemClass: number;
  inventoryType: number;
  /** Classes the item is limited to; null = every class. */
  classes: readonly WowClassId[] | null;
  /** The side whose races may use it (N = both). */
  side: Faction;
  /** The client's vendor price in copper, before any reputation discount; null when it has none. */
  price: number | null;
  bindOnPickup: boolean;
  /** The profession skill line it needs (recipes); null when none. */
  skillLine: number | null;
  skill: number | null;
  teaches: ReputationTeaches | null;
  /** In Classic but not in the Forever client — every fact about it is Classic data. */
  classicOnly: boolean;
  vendors: readonly ReputationVendor[];
  quests: readonly ReputationRewardQuest[];
}
