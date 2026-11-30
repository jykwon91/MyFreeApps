import type { FarmMobKind } from "@/games/wow-forever/types/farm/farmMobKind";
import type { DropMob } from "@/games/wow-forever/types/recipeSources";

/** One mob in one zone that drops a material. */
export interface FarmMob extends Pick<DropMob, "name" | "minLevel" | "maxLevel" | "chance" | "spot"> {
  kind: FarmMobKind;
  /** About how many are up at once in that zone (Classic spawn data). */
  spawns: number;
}
