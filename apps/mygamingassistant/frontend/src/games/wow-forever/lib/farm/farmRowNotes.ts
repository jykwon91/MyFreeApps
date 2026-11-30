import { FARM_KIND_COUNT, FARM_KIND_NOTE } from "@/games/wow-forever/data/farm/farmConfig";
import { canFarm } from "@/games/wow-forever/food/recipeSources";
import type { FarmDrop } from "@/games/wow-forever/types/farm/farmDrop";
import type { FarmMob } from "@/games/wow-forever/types/farm/farmMob";
import { FARM_MOB_KIND, type FarmMobKind } from "@/games/wow-forever/types/farm/farmMobKind";

/** "about 1 in 6 kills"; "most kills" when it drops more often than not. */
export function oddsText(chance: number): string {
  const kills = Math.round(100 / chance);
  return kills <= 1 ? "most kills" : `about 1 in ${kills.toLocaleString("en-US")} kills`;
}

/** About how many kills `need` drops take, if each drop gives one. */
export function killsFor(need: number, chance: number): number {
  return Math.ceil((need * 100) / chance);
}

/** What a mob's row says after its drop chance: odds, how many there are, the continent, and any catch. */
export function farmRowNote(mob: FarmMob, continent: string, level: number | null): string {
  const spawns = mob.spawns === 1 ? "1 spawn" : `about ${mob.spawns} spawns`;
  const parts = [oddsText(mob.chance), spawns];
  if (continent) parts.push(continent);
  if (mob.kind !== FARM_MOB_KIND.farm) parts.push(FARM_KIND_NOTE[mob.kind]);
  if (level !== null && !canFarm(mob, level)) parts.push(`Too high for level ${level}`);
  return parts.join(" · ");
}

/** "3 elite, 2 rare, 1 town": how many mobs are left out of the ranking, and why. */
export function otherCountsText(counts: FarmDrop["otherCounts"]): string {
  return Object.entries(counts)
    .map(([kind, count]) => `${count} ${FARM_KIND_COUNT[kind as Exclude<FarmMobKind, typeof FARM_MOB_KIND.farm>]}`)
    .join(", ");
}
