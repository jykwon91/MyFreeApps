/**
 * Which herbs to pick for gold at your skill, and where. Ranked by what one herb
 * sells for at the auction house (market value, never a typed price); herbs
 * nobody is selling go last. There is no gold-an-hour figure: Classic's data
 * holds spawn points but not herb respawn times, so a rate would be invented.
 */
import {
  HERB_OTHER_ZONES,
  HERBS_SHOWN,
  MIN_ZONE_SPAWNS,
  SHARED_ZONES_SHOWN,
  WORTH_FARMING_MIN_COPPER,
  WORTH_FARMING_MIN_SHARE,
} from "../data/professions/gathering/gatheringConfig";
import { isHostileGround } from "../food/recipeSources";
import { zoneAboveYou } from "../gathering/zoneAboveYou";
import { auctionCopper } from "../prices/auctionPrices";
import type { HerbGoldEmptyReason } from "../types/gold/herbGoldEmptyReason";
import type { HerbGoldRow } from "../types/gold/herbGoldRow";
import type { HerbGoldSummary } from "../types/gold/herbGoldSummary";
import { HERB_VERDICT, type HerbVerdict } from "../types/gold/herbVerdict";
import type { HerbSharedZone } from "../types/gold/herbSharedZone";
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
  /** Null while loading or failed: herbs are then unpriced and ranked by spawns. */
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

/** Why no herb is listed: your level hides every zone they grow in, or no zone on your side has enough spawns. */
export function herbGoldEmptyReason(input: HerbGoldInput): HerbGoldEmptyReason {
  const levelHides = input.level !== null && herbGoldRows({ ...input, level: null }).length > 0;
  return levelHides ? "level" : "spawns";
}

/**
 * The herbs you can pick at `skill` (rare ones such as Black Lotus are no farm
 * target), each with its densest safe zone, highest price first (unpriced herbs by spawns),
 * and a verdict on whether it is worth farming (null when prices failed to load).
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
      copper,
      cheapest: prices?.byId.get(resolved.node.itemId)?.minBuyout,
      verdict: null,
      forSale: copper === undefined ? null : (prices?.byId.get(resolved.node.itemId)?.quantity ?? null),
      spot: best.spot,
      count: best.count,
      levels: zoneById.get(best.spot.zoneId)?.levels ?? null,
      others: rest.slice(0, HERB_OTHER_ZONES).map((s) => ({ spot: s.spot, count: s.count })),
    });
  }
  return withVerdicts(rows.sort(byGold).slice(0, HERBS_SHOWN), prices !== null);
}

function verdictFor(copper: number | undefined, topCopper: number): HerbVerdict {
  if (copper === undefined) return HERB_VERDICT.unpriced;
  const worth = copper >= WORTH_FARMING_MIN_COPPER && copper >= topCopper * WORTH_FARMING_MIN_SHARE;
  return worth ? HERB_VERDICT.worth : HERB_VERDICT.cheap;
}

/** Marks each row worth farming, cheap or unpriced against the best-priced herb listed; no verdicts without prices. */
function withVerdicts(rows: HerbGoldRow[], pricesLoaded: boolean): HerbGoldRow[] {
  if (!pricesLoaded) return rows;
  const topCopper = Math.max(0, ...rows.map((r) => r.copper ?? 0));
  return rows.map((r) => ({ ...r, verdict: verdictFor(r.copper, topCopper) }));
}

/** The herbs to look for and the cheap ones to skip. Unpriced herbs are in neither list; empty without verdicts. */
export function herbGoldSummary(rows: readonly HerbGoldRow[]): HerbGoldSummary {
  const named = (verdict: HerbVerdict) => rows.filter((r) => r.verdict === verdict).map((r) => r.name);
  return { look: named(HERB_VERDICT.worth), skip: named(HERB_VERDICT.cheap) };
}

/** Zones where 2+ worth-farming herbs grow (best or next-best zone), the most herbs first. */
export function herbSharedZones(rows: readonly HerbGoldRow[]): HerbSharedZone[] {
  const byZone = new Map<number, HerbSharedZone & { herbs: string[] }>();
  for (const row of rows) {
    if (row.verdict !== HERB_VERDICT.worth) continue;
    for (const { spot } of [{ spot: row.spot }, ...row.others]) {
      const zone = byZone.get(spot.zoneId) ?? { zoneId: spot.zoneId, zoneName: spot.zoneName, herbs: [] };
      zone.herbs.push(row.name);
      byZone.set(spot.zoneId, zone);
    }
  }
  return [...byZone.values()]
    .filter((z) => z.herbs.length >= 2)
    .sort((a, b) => b.herbs.length - a.herbs.length || a.zoneId - b.zoneId)
    .slice(0, SHARED_ZONES_SHOWN);
}
