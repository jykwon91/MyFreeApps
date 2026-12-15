import { MIN_PICKABLE_SHARE, MIN_ZONE_SPAWNS, UNTRAINED_SKILL, ZONE_LEVEL_SLACK, ZONES_SHOWN } from "../data/professions/gathering/gatheringConfig";
import { isHostileGround } from "../food/recipeSources";
import { gatherNow } from "./gatherNow";
import { isWorthSkill, nodeColor } from "./nodeColors";
import { bandSkill } from "./routeBand";
import { zoneLevelGap } from "./zoneLevelGap";
import type { GatheringZone } from "../types/gathering/gatheringZone";
import type { GatheringZoneNode } from "../types/gathering/gatheringZoneNode";
import type { ResolvedNode } from "../types/gathering/resolvedNode";
import { SKILL_COLOR } from "../types/gathering/skillColor";
import type { ObjectSpot } from "../types/recipeSources";
import type { PlayerFaction, WorldZone } from "../types/worldMap";

export interface ZoneRankInput {
  nodes: readonly ResolvedNode[];
  skill: number | null;
  faction: PlayerFaction;
  /** Your level; null = not set (zones then rank by spawns only). */
  level: number | null;
  zoneById: ReadonlyMap<number, WorldZone>;
}

export interface BandZoneInput extends ZoneRankInput {
  /** The band's skills, "115–170". */
  skillRange: string;
  /** Every node of the profession, not only the band's: what the zone's pickable share is measured against. */
  allNodes: readonly ResolvedNode[];
}

type ZonesFor = Omit<ZoneRankInput, "nodes" | "skill"> & {
  /** The skill the zones are ranked for. */
  skill: number;
  /** Yours, which decides what's marked as locked. */
  yours: number;
  /** Every node of the profession: a zone's total, and the part of it you can pick at `skill`. */
  allNodes: readonly ResolvedNode[];
};

/**
 * The nodes to go to: the common ones worth skill now (rare ones only when
 * nothing common is), else — past every node's yellow — the highest you can gather.
 */
function targetNodes(nodes: readonly ResolvedNode[], skill: number | null): ResolvedNode[] {
  const worth = gatherNow(nodes, skill).now.map((n) => n.resolved);
  const common = worth.filter((n) => !n.node.rare);
  if (common.length) return common;
  if (worth.length) return worth;
  const gatherable = nodes.filter((n) => skill !== null && nodeColor(n.thresholds, skill) !== SKILL_COLOR.red && !n.node.rare);
  return gatherable.slice(-1);
}

/**
 * What ranks a band's zones: the nodes worth skill at `skill` (orange or yellow), else what's open and
 * not grey — rare ones only when nothing common is.
 */
function rankingNodes(nodes: readonly ResolvedNode[], skill: number): ResolvedNode[] {
  const worth = nodes.filter((n) => isWorthSkill(nodeColor(n.thresholds, skill)));
  const open = worth.length
    ? worth
    : nodes.filter((n) => {
        const color = nodeColor(n.thresholds, skill);
        return color !== SKILL_COLOR.red && color !== SKILL_COLOR.grey;
      });
  const common = open.filter((n) => !n.node.rare);
  return common.length ? common : open;
}

/** Most of the zone's spawns of this profession can be picked at the skill it was ranked for. */
function mostlyPickable(zone: GatheringZone): boolean {
  return zone.totalCount > 0 && zone.pickableCount / zone.totalCount >= MIN_PICKABLE_SHARE;
}

function compareZones(level: number | null) {
  return (a: GatheringZone, b: GatheringZone): number => {
    if (a.aboveYou !== b.aboveYou) return Number(a.aboveYou) - Number(b.aboveYou);
    if (mostlyPickable(a) !== mostlyPickable(b)) return Number(mostlyPickable(b)) - Number(mostlyPickable(a));
    if (level !== null) {
      const byGap = zoneLevelGap(a.levels, level) - zoneLevelGap(b.levels, level);
      if (byGap) return byGap;
    }
    return b.count - a.count;
  };
}

interface Found {
  resolved: ResolvedNode;
  spot: ObjectSpot;
}

/** The nodes of `targets` in each zone that isn't the other faction's, in the order given. */
function foundByZone(targets: readonly ResolvedNode[], faction: PlayerFaction): Map<number, Found[]> {
  const zones = new Map<number, Found[]>();
  for (const resolved of targets) {
    for (const spot of resolved.spots) {
      if (spot.count < MIN_ZONE_SPAWNS || isHostileGround(spot.spot, faction)) continue;
      const found = zones.get(spot.spot.zoneId) ?? [];
      // Spots run busiest first, so a node's first one in a zone is the one that counts.
      if (!found.some((f) => f.resolved === resolved)) found.push({ resolved, spot });
      zones.set(spot.spot.zoneId, found);
    }
  }
  return zones;
}

function zoneNode({ resolved }: Found, skill: number): GatheringZoneNode {
  const { orange } = resolved.thresholds;
  return { id: resolved.node.itemId, name: resolved.node.name, requires: orange, needs: orange > skill ? orange : null };
}

/** Spawn points across the finds: nodes sharing a spawn pool count once, as the busiest of them. */
function spawnCount(found: readonly Found[]): number {
  const pools = new Map<string, number>();
  for (const { resolved, spot } of found) {
    const pool = resolved.node.spawnPool ?? resolved.node.node;
    pools.set(pool, Math.max(pools.get(pool) ?? 0, spot.count));
  }
  return [...pools.values()].reduce((sum, count) => sum + count, 0);
}

/** Spawn points of every node of the profession in a zone, and how many of them take no more than `skill`. */
function zoneShare(found: readonly Found[] | undefined, skill: number): { total: number; pickable: number } {
  const all = found ?? [];
  return { total: spawnCount(all), pickable: spawnCount(all.filter((f) => f.resolved.thresholds.orange <= skill)) };
}

/**
 * Where `shown` spawn: one row per zone with any of the `ranking` nodes, naming
 * what of `shown` is there, counting and pointing at the `ranking` ones.
 */
function zonesWith(shown: readonly ResolvedNode[], ranking: readonly ResolvedNode[], { skill, yours, allNodes, faction, level, zoneById }: ZonesFor): GatheringZone[] {
  const zones: GatheringZone[] = [];
  const everything = foundByZone(allNodes, faction);
  for (const [zoneId, found] of foundByZone(shown, faction)) {
    const counted = found.filter((f) => ranking.includes(f.resolved));
    if (!counted.length) continue;
    const busiest = counted.reduce((best, f) => (f.spot.count > best.spot.count ? f : best)).spot;
    const levels = zoneById.get(zoneId)?.levels ?? null;
    const share = zoneShare(everything.get(zoneId), skill);
    zones.push({
      zoneId,
      zoneName: busiest.spot.zoneName,
      count: spawnCount(counted),
      totalCount: share.total,
      pickableCount: share.pickable,
      skill,
      nodes: found.map((f) => zoneNode(f, yours)),
      spot: busiest.spot,
      levels,
      aboveYou: level !== null && levels !== null && levels[0] > level + ZONE_LEVEL_SLACK,
    });
  }
  return zones;
}

/**
 * Two or three zones to gather in for your faction, skill and level. The
 * other faction's ground is left out; zones whose mobs are above you are
 * kept but listed last; so are zones where most of the profession's spawns need more skill than
 * you have; the rest go by how well the zone's Forever level
 * range fits you, then by Classic spawn count.
 */
export function rankZones({ nodes, skill, faction, level, zoneById }: ZoneRankInput): GatheringZone[] {
  const targets = targetNodes(nodes, skill);
  const at = skill ?? UNTRAINED_SKILL;
  const zones = zonesWith(targets, targets, { skill: at, yours: at, allNodes: nodes, faction, level, zoneById });
  return zones.sort(compareZones(level)).slice(0, ZONES_SHOWN);
}

/**
 * The best zones for one band of the leveling route: zones where most of the
 * profession's spawns can be picked first, then the most spawns worth skill (at
 * your skill in the band, else its first), since the band is about skill rather
 * than your level; zones above you still go last.
 */
export function bandZones({ nodes, allNodes, skillRange, skill, faction, level, zoneById }: BandZoneInput): GatheringZone[] {
  const at = bandSkill(skillRange, skill);
  const zones = zonesWith(nodes, rankingNodes(nodes, at), { skill: at, yours: skill ?? at, allNodes, faction, level, zoneById });
  return zones.sort(compareZones(null)).slice(0, ZONES_SHOWN);
}
