import type { FarmMob } from "@/games/wow-forever/types/farm/farmMob";
import type { FarmMobKind } from "@/games/wow-forever/types/farm/farmMobKind";
import type { InstanceDrop } from "@/games/wow-forever/types/itemPages/instanceDrop";

/** Everything Classic's creature loot says about one material. */
export interface FarmDrop {
  /** The mobs worth farming, highest drop chance first. */
  mobs: readonly FarmMob[];
  /** Farmable mobs below the ones listed. */
  lower: number;
  /** The first mob is far above everything else, so the data is suspect. */
  outlier: boolean;
  /** The likeliest mobs left out of the ranking, each saying why. */
  others: readonly FarmMob[];
  /** How many mobs are left out, per reason (more than `others` lists). */
  otherCounts: Readonly<Partial<Record<FarmMobKind, number>>>;
  /** Mobs with no fixed spawn anywhere (summoned or scripted). */
  unplaced: number;
  /** Dungeon and raid mobs, and how many more there are. */
  instance: readonly InstanceDrop[];
  instanceMore: number;
  /** Levels of the mobs whose shared world-drop loot can give it; null when none does. */
  world: readonly [number, number] | null;
}
