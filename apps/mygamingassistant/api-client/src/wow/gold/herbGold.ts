/**
 * Which herbs to pick for gold at your skill, and where. Ranked by what one herb
 * sells for at the auction house (market value, never a typed price); herbs
 * nobody is selling go last. There is no gold-an-hour figure: Classic's data
 * holds spawn points but not herb respawn times, so a rate would be invented.
 */
import { HERB_OTHER_ZONES, HERBS_SHOWN, MIN_ZONE_SPAWNS } from "../data/professions/gathering/gatheringConfig";
import { isHostileGround } from "../food/recipeSources";
import { zoneAboveYou } from "../gathering/zoneAboveYou";
import { auctionCopper } from "../prices/auctionPrices";
import type { HerbGoldRow } from "../types/gold/herbGoldRow";
import type { ResolvedNode } from "../types/gathering/resolvedNode";
import type { AuctionPrices } from "../types/auctionPrices";
import type { ObjectSpot } from "../types/recipeSources";
import type { PlayerFaction, WorldZone } from "../types/worldMap";

export interface HerbGoldInput {
  nodes: readonly ResolvedNode[];
  /** Your Herbalism skill; null = not set, so nothing is picked. */
  skill: number | null;
  faction: PlayerFaction;
  /** Your level; zones whose mobs are above you are left out. Null = not set (none left out). */
  level: number | null;
  zoneById: ReadonlyMap<number, WorldZone>;
  /** Null while loading or failed: every herb is then unpriced. */
  prices: AuctionPrices | null;
}

/** Zones worth the trip: enough spawns, not the other faction's ground, mobs not above you; busiest first. */
function safeSpots(resolved: ResolvedNode, { faction, level, zoneById }: HerbGoldInput): ObjectSpot[] {
  return resolved.spots
    .filter(
      (s) =>
        s.count >= MIN_ZONE_SPAWNS &&
        !isHostileGround(s.spot, faction) &&
        !zoneAboveYou(zoneById.get(s.spot.zoneId)?.levels ?? null, level),
    )
    .sort((a, b) => b.count - a.count || a.spot.zoneId - b.spot.zoneId);
}

function byGold(a: HerbGoldRow, b: HerbGoldRow): number {
  if ((a.copper === undefined) !== (b.copper === undefined)) return a.copper === undefined ? 1 : -1;
  return (b.copper ?? 0) - (a.copper ?? 0) || b.count - a.count || a.itemId - b.itemId;
}

/**
 * The herbs you can pick at `skill` (rare ones such as Black Lotus are no farm
 * target), each with its densest safe zone, best-selling first.
 */
export function herbGoldRows(input: HerbGoldInput): HerbGoldRow[] {
  const { nodes, skill, prices, zoneById } = input;
  if (skill === null) return [];
  const rows: HerbGoldRow[] = [];
  for (const resolved of nodes) {
    if (resolved.node.rare || resolved.thresholds.orange > skill) continue;
    const [best, ...rest] = safeSpots(resolved, input);
    if (!best) continue;
    const copper = auctionCopper(prices, resolved.node.itemId);
    rows.push({
      itemId: resolved.node.itemId,
      name: resolved.node.name,
      requires: resolved.thresholds.orange,
      copper,
      forSale: copper === undefined ? null : (prices?.byId.get(resolved.node.itemId)?.quantity ?? null),
      spot: best.spot,
      count: best.count,
      levels: zoneById.get(best.spot.zoneId)?.levels ?? null,
      others: rest.slice(0, HERB_OTHER_ZONES).map((s) => ({ zoneName: s.spot.zoneName, count: s.count })),
    });
  }
  return rows.sort(byGold).slice(0, HERBS_SHOWN);
}
