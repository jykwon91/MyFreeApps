/** Where the website serves map art (`frontend/public/wow-maps`). The phone puts the website's address in front. */
const MAP_ART_DIR = "/wow-maps";

/** A map's picture, by uiMapId. */
export function mapArtPath(mapId: number): string {
  return `${MAP_ART_DIR}/${mapId}.webp`;
}

/** A zone's highlight cut-out, drawn over its continent. */
export function mapHighlightPath(mapId: number): string {
  return `${MAP_ART_DIR}/highlight/${mapId}.webp`;
}
