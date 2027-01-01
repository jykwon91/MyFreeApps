import type { MapPoi } from "@mygamingassistant/api-client/wow/types/worldMap";
import type { LucideIcon } from "lucide-react-native";
import { MAP_POI_FALLBACK_GLYPH, MAP_POI_GLYPHS } from "../constants/wowMapGlyphs";

/** The picture for a map place's kind: a quest giver's scroll, a flight master's plane. */
export function mapPoiGlyph(poi: Pick<MapPoi, "kind" | "subkind">): LucideIcon {
  return MAP_POI_GLYPHS[poi.subkind] ?? MAP_POI_GLYPHS[poi.kind] ?? MAP_POI_FALLBACK_GLYPH;
}
