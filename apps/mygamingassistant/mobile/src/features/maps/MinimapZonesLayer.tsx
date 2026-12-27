import type { MapZone, ZoneDensity } from "@mygamingassistant/api-client/types/game";
import { Polygon } from "react-native-svg";
import { MINIMAP_COLORS, MINIMAP_PIN, MINIMAP_VIEW_BOX } from "../../constants/minimap";

interface MinimapZonesLayerProps {
  zones: readonly MapZone[];
  density: ZoneDensity | undefined;
  activeZoneSlug: string | null;
  /** Units of the minimap's square per point on the screen, so outlines keep their width at any zoom. */
  unitsPerPoint: number;
}

/** Each zone's outline over the picture: shaded green when it has lineups, blue when the board is narrowed to it (as the website's minimap). */
export default function MinimapZonesLayer({ zones, density, activeZoneSlug, unitsPerPoint }: MinimapZonesLayerProps) {
  return zones.map((zone) => {
    if (zone.polygon_points.length === 0) return null;
    const hasLineups = (density?.[zone.id]?.count ?? 0) > 0;
    const isActive = zone.slug === activeZoneSlug;
    let fill: string = hasLineups ? MINIMAP_COLORS.zoneHasLineups : MINIMAP_COLORS.zoneEmpty;
    let stroke: string = hasLineups ? MINIMAP_COLORS.zoneStrokeHasLineups : MINIMAP_COLORS.zoneStrokeEmpty;
    if (isActive) {
      fill = MINIMAP_COLORS.zoneActive;
      stroke = MINIMAP_COLORS.zoneStrokeActive;
    }
    return (
      <Polygon
        key={zone.id}
        fill={fill}
        points={zone.polygon_points.map((point) => `${point.x * MINIMAP_VIEW_BOX},${point.y * MINIMAP_VIEW_BOX}`).join(" ")}
        stroke={stroke}
        strokeWidth={(isActive ? MINIMAP_PIN.zoneActiveStrokeWidth : MINIMAP_PIN.zoneStrokeWidth) * unitsPerPoint}
        testID={`minimap-zone-${zone.slug}`}
      />
    );
  });
}
