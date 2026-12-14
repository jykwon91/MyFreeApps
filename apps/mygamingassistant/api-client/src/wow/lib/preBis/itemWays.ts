import { questsFor } from "../../food/recipeSources";
import { splitInstanceDrops } from "../itemPages/itemSourceSections";
import type { PlaceSeeker } from "../../types/builds/placeSeeker";
import { PRE_BIS_WORLD_BOSSES } from "../../data/preBis/preBisConfig";
import type { CraftedBy } from "../../types/itemPages/craftedBy";
import type { ItemPageSources } from "../../types/itemPages/itemPageSources";
import type { InstanceDrop } from "../../types/itemPages/instanceDrop";
import type { PreBisWay } from "../../types/preBis/preBisWay";
import type { PreBisReward } from "../../types/preBis/preBisReward";
import type { ProvenanceTag } from "../../types/provenance/provenanceTag";
import { INSTANCE_KIND } from "../../types/itemPages/instanceKind";
import { FACTION } from "../../types/worldMap";

function boss(drop: InstanceDrop, raid: boolean): PreBisWay {
  return { kind: "boss", mob: drop.name, chance: drop.chance, instance: drop.instance, raid };
}

/**
 * Every way this player can get an item: quest (nothing to roll), vendor,
 * reputation, dungeon, crafted, open world, containers, raid last. The other
 * faction's vendors and quests, and another class's quests, are left out.
 */
export function itemWays(
  known: ItemPageSources | null,
  crafted: readonly CraftedBy[],
  rewards: readonly PreBisReward[],
  { faction, classId }: PlaceSeeker,
  rewardProof: (questId: number) => ProvenanceTag,
): PreBisWay[] {
  const other = faction === FACTION.alliance ? FACTION.horde : FACTION.alliance;
  const ways: PreBisWay[] = [];
  const reputation: PreBisWay[] = rewards
    .filter((r) => r.side !== other && (r.classes === null || r.classes.includes(classId)))
    .filter((r) => r.vendors.length === 0 || r.vendors.some((v) => v.faction !== other))
    .map((r) => ({
      kind: "reputation",
      faction: r.factionName,
      rank: r.rank,
      price: r.price,
      vendors: r.vendors.filter((v) => v.faction !== other).map((v) => ({ name: v.name, spot: v.spot })),
    }));
  if (!known) return [...reputation, ...crafted.map((craft): PreBisWay => ({ kind: "crafted", craft }))];

  const { sources, quests, instanceDrops } = known;
  const questWays = questsFor(quests, faction)
    .filter((q) => !q.classes || q.classes === classId)
    .map((q) => ({
      kind: "quest" as const,
      questId: q.id,
      title: q.title,
      level: q.level,
      minLevel: q.minLevel,
      hasPage: q.hasPage,
      reward: rewardProof(q.id),
      // No giver on the map, and it starts inside a raid.
      raid: q.start?.instance?.kind === INSTANCE_KIND.raid,
    }));
  ways.push(...questWays.filter((way) => !way.raid));
  // A vendor that only sells at a reputation rank is listed with the rank.
  const gated = new Set(rewards.flatMap((r) => r.vendors.map((v) => v.name)));
  for (const v of sources.vendors.filter((v) => v.faction !== other && !gated.has(v.name))) {
    ways.push({ kind: "vendor", vendor: v.name, spot: { zoneId: v.zoneId, zoneName: v.zoneName, subzone: v.subzone, x: v.x, y: v.y } });
  }
  ways.push(...reputation);
  const { dungeon, raid } = splitInstanceDrops(instanceDrops);
  ways.push(...dungeon.map((d) => boss(d, false)));
  ways.push(...crafted.map((craft): PreBisWay => ({ kind: "crafted", craft })));
  if (sources.drop) {
    const [mob] = sources.drop.mobs;
    ways.push({
      kind: "drop",
      mob: mob?.name ?? null,
      chance: mob?.chance ?? null,
      levels: sources.drop.levels,
      spot: mob?.spot ?? null,
      zones: sources.drop.zones,
      raid: sources.drop.mobs.length > 0 && sources.drop.mobs.every((m) => PRE_BIS_WORLD_BOSSES.has(m.name)),
    });
  }
  if (sources.containers.length) ways.push({ kind: "container", names: sources.containers });
  ways.push(...questWays.filter((way) => way.raid));
  ways.push(...raid.map((d) => boss(d, true)));
  return ways;
}

/**
 * A quest the Forever client doesn't list (the Ahn'Qiraj war effort, tier sets): it has no quest page and isn't
 * counted, even when Blizzard's API still has it.
 */
export function isUnlistedQuest(from: { kind: string; hasPage?: boolean }): boolean {
  return from.kind === "quest" && !from.hasPage;
}

/** A way that doesn't need a raid, and isn't a quest Forever doesn't list. */
export function isPreRaidWay(way: PreBisWay): boolean {
  if (way.kind === "quest") return !isUnlistedQuest(way) && !way.raid;
  return !((way.kind === "boss" || way.kind === "drop") && way.raid);
}

/** Why an item that scores higher than the pick was passed over. */
export function leftOutReason(ways: readonly PreBisWay[]): string {
  if (ways.length === 0) return "no known source";
  if (ways.every(isUnlistedQuest)) return "only a quest the Forever client doesn't list";
  return "raid only";
}
