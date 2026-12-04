import type { WorldZone } from "../types/worldMap";
import { decodeZone } from "../worldMap/decodeWorldMap";

/** Forever's zones (`zones.json`: names, levels, territory), by id. */
export async function loadZoneById(): Promise<ReadonlyMap<number, WorldZone>> {
  const zones = await import("../data/worldMap/zones.json");
  const decoded = (zones.default.zones as readonly unknown[]).map(decodeZone);
  return new Map(decoded.map((z) => [z.id, z]));
}
