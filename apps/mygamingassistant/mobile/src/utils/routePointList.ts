import type { ArtPixel } from "@mygamingassistant/api-client/wow/types/mapLayers/artPixel";

/** A leg's points as an SVG polyline's `points`, in art pixels to a tenth. */
export function routePointList(points: readonly ArtPixel[]): string {
  return points.map((p) => `${p.px.toFixed(1)},${p.py.toFixed(1)}`).join(" ");
}
