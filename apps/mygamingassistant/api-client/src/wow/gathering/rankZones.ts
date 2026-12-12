import { MIN_ZONE_SPAWNS, ZONE_LEVEL_SLACK, ZONES_SHOWN } from "../data/professions/gathering/gatheringConfig";
import { isHostileGround } from "../food/recipeSources";
import { gatherNow } from "./gatherNow";
import { nodeColor } from "./nodeColors";
import { zoneLevelGap } from "./zoneLevelGap";
import type { GatheringZone } from "../types/gathering/gatheringZone";
import type { ResolvedNode } from "../types/gathering/resolvedNode";
import { SKILL_COLOR } from "../types/gathering/skillColor";
import type { PlayerFaction, WorldZone } from "../types/worldMap";

export interface ZoneRankInput {
  nodes: readonly ResolvedNode[];
  skill: number | null;
  faction: PlayerFaction;
  /** Your level; null = not set (zones then rank by spawns only). */
  level: number | null;
  zoneById: ReadonlyMap<number, WorldZone>;
}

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

function compareZones(level: number | null) {
  return (a: GatheringZone, b: GatheringZone): number => {
    if (a.aboveYou !== b.aboveYou) return Number(a.aboveYou) - Number(b.aboveYou);
    if (level !== null) {
      const byGap = zoneLevelGap(a.levels, level) - zoneLevelGap(b.levels, level);
      if (byGap) return byGap;
    }
    return b.count - a.count;
  };
}

/** Where `targets` spawn, for your faction: one row per zone, with what's there and its busiest spot. */
function zonesWith(targets: readonly ResolvedNode[], faction: PlayerFaction, level: number | null, zoneById: ReadonlyMap<number, WorldZone>): GatheringZone[] {
  const zones = new Map<number, GatheringZone>();
  for (const resolved of targets) {
    const nodeRef = { id: resolved.node.itemId, name: resolved.node.name };
    for (const o of resolved.spots) {
      if (o.count < MIN_ZONE_SPAWNS || isHostileGround(o.spot, faction)) continue;
      const known = zones.get(o.spot.zoneId);
      if (known) {
        if (!known.nodes.some((n) => n.name === resolved.node.name)) known.nodes = [...known.nodes, nodeRef];
        if (o.count > known.count) Object.assign(known, { count: o.count, spot: o.spot });
        continue;
      }
      const levels = zoneById.get(o.spot.zoneId)?.levels ?? null;
      zones.set(o.spot.zoneId, {
        zoneId: o.spot.zoneId,
        zoneName: o.spot.zoneName,
        count: o.count,
        nodes: [nodeRef],
        spot: o.spot,
        levels,
        aboveYou: level !== null && levels !== null && levels[0] > level + ZONE_LEVEL_SLACK,
      });
    }
  }
  return [...zones.values()];
}

/**
 * Two or three zones to gather in for your faction, skill and level. The
 * other faction's ground is left out; zones whose mobs are above you are
 * kept but listed last; the rest go by how well the zone's Forever level
 * range fits you, then by Classic spawn count.
 */
export function rankZones({ nodes, skill, faction, level, zoneById }: ZoneRankInput): GatheringZone[] {
  return zonesWith(targetNodes(nodes, skill), faction, level, zoneById).sort(compareZones(level)).slice(0, ZONES_SHOWN);
}

/**
 * The best zones for one band of the leveling route: most spawns first, since
 * the band is about skill rather than your level; zones above you still go last.
 */
export function bandZones({ nodes, faction, level, zoneById }: Omit<ZoneRankInput, "skill">): GatheringZone[] {
  return zonesWith(nodes, faction, level, zoneById).sort(compareZones(null)).slice(0, ZONES_SHOWN);
}
