import { DEFAULT_MAP_LAYERS } from "../../data/worldMap/layerCatalog";
import { MAX_MARKS_PER_MAP, WORLD_MAP_PAGE_PATH } from "../../data/worldMap/mapMarks";
import { MAP_MARK_STYLE } from "../../data/worldMap/mapMarkStyles";
import { fitSpots } from "../rares/rareMapHref";
import type { FarmMapLink } from "../../types/farm/farmMapLink";
import type { FarmMob } from "../../types/farm/farmMob";
import { encodeMapViewFragment } from "../../worldMap/mapViewShare";

/** The World Map with a pin for each row in the same zone as the first (best) one; null when there are no rows. */
export function farmMapLink(itemId: number, mobs: readonly FarmMob[]): FarmMapLink | null {
  const first = mobs.find((m) => m.spot)?.spot;
  if (!first) return null;
  const spots = mobs
    .flatMap((m) => (m.spot && m.spot.zoneId === first.zoneId ? [{ x: m.spot.x, y: m.spot.y, label: m.name }] : []))
    .slice(0, MAX_MARKS_PER_MAP);
  const fragment = encodeMapViewFragment({
    mapId: first.zoneId,
    viewport: fitSpots(spots),
    layers: DEFAULT_MAP_LAYERS,
    marks: { marks: spots.map((s, i) => ({ ...s, id: `farm-${itemId}-${i}`, style: MAP_MARK_STYLE.pin })), route: [] },
  });
  return { href: `${WORLD_MAP_PAGE_PATH}?m=${first.zoneId}#${fragment}`, zoneName: first.zoneName, pins: spots.length };
}
