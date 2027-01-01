import type { Lineup, MapDetail, MapZone, ZoneDensity } from "@mygamingassistant/api-client/types/game";
import { makeLineup, utilityTypeRead, zoneRead } from "@mygamingassistant/api-client/testSupport/lineupFixtures";
import { CS2, LINEUP_IDS, MIRAGE } from "./gameFixtures";

/** A zone with a square outline, as 0..1 across and down the picture. */
function square(name: string, left: number, top: number, size: number): MapZone {
  return {
    ...zoneRead(name),
    polygon_points: [
      { x: left, y: top },
      { x: left + size, y: top },
      { x: left + size, y: top + size },
      { x: left, y: top + size },
    ],
  };
}

export const A_SITE = square("A Site", 0.6, 0.1, 0.3);
export const B_SITE = square("B Site", 0.1, 0.6, 0.3);
export const MID = zoneRead("Mid");

/** Mirage with outlines on its zones, so a tap can land on one. */
export const MIRAGE_WITH_OUTLINES: MapDetail = { ...MIRAGE, zones: [A_SITE, B_SITE, MID] };

/** The lineups' counts per zone, as the server answers. */
export const DENSITY: ZoneDensity = {
  [A_SITE.id]: { count: 2, by_utility: { smoke: 1, flash: 1 } },
  [B_SITE.id]: { count: 0, by_utility: {} },
};

interface PlacedSpec {
  id: string;
  title?: string;
  stand: { x: number; y: number } | null;
  target: { x: number; y: number } | null;
  /** A placed spot somebody marked, not the middle of a zone. */
  isMarked?: boolean;
}

function placed({ id, stand, target, isMarked = true }: PlacedSpec): Lineup {
  return makeLineup({
    id,
    game_id: CS2.id,
    map_id: MIRAGE.id,
    side: "side_a",
    title: "",
    target_zone: A_SITE,
    stand_zone: zoneRead("Ramp"),
    utility_type: utilityTypeRead("smoke", { name: "Smoke Grenade" }),
    effective_stand_x: stand?.x ?? null,
    effective_stand_y: stand?.y ?? null,
    effective_target_x: target?.x ?? null,
    effective_target_y: target?.y ?? null,
    stand_anchor_x: isMarked && stand ? stand.x : null,
    stand_anchor_y: isMarked && stand ? stand.y : null,
    target_anchor_x: isMarked && target ? target.x : null,
    target_anchor_y: isMarked && target ? target.y : null,
  });
}

/** Three lineups, far apart on the picture: both ends, only where it lands, and only where you stand. */
export const BOTH_ENDS = placed({ id: LINEUP_IDS[0], stand: { x: 0.2, y: 0.8 }, target: { x: 0.7, y: 0.2 } });
export const TARGET_ONLY = placed({ id: LINEUP_IDS[1], stand: null, target: { x: 0.8, y: 0.4 } });
export const STAND_ONLY = placed({ id: LINEUP_IDS[2], stand: { x: 0.5, y: 0.5 }, target: null, isMarked: false });
export const PLACED_LINEUPS: Lineup[] = [BOTH_ENDS, TARGET_ONLY, STAND_ONLY];

/** A lineup that stands at the same spot as BOTH_ENDS, so their pins are one badge. */
export const NEIGHBOUR = placed({ id: "7c1f0a52-62f4-4f0c-9c0f-6a1d2f6d3a09", stand: { x: 0.2, y: 0.8 }, target: { x: 0.3, y: 0.3 } });
