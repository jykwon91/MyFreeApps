import { MAP_MARKER_COLORS, MAP_MARKER_FALLBACK } from "../constants/wowMapMarkerColors";

/** A marker's colour, from the shared code's fill class. */
export function mapMarkerColor(className: string): string {
  return MAP_MARKER_COLORS[className] ?? MAP_MARKER_FALLBACK;
}
