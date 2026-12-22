import { mapArtPath } from "@mygamingassistant/api-client/wow/lib/worldMap/mapArtPath";
import { WEB_BASE_URL } from "../constants/api";

/** Where a zone's map picture is served from: the website's own copy, the one its map draws. */
export function mapArtUrl(zoneId: number): string {
  return `${WEB_BASE_URL}${mapArtPath(zoneId)}`;
}
