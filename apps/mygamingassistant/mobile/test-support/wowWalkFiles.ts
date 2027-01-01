import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";

/** The website's own walk file for a continent, as the phone's loader hands it over once it has inflated it. */
export function walkFile(mapId: number): ArrayBuffer {
  const bytes = gunzipSync(readFileSync(join(__dirname, "../../frontend/public/wow-walk", `${mapId}.walk`)));
  return new Uint8Array(bytes).buffer;
}

/** The phone's walk-file loader, replaced so a test never reaches the website; it answers with the website's own files. */
export function spyOnWalkGraph() {
  return jest.spyOn(getWowPlatform().dataFiles as { walkGraph: (mapId: number) => Promise<ArrayBuffer> }, "walkGraph");
}
