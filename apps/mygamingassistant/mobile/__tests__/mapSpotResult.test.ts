import { MAP_H, MAP_W } from "@mygamingassistant/api-client/wow/data/worldMap/mapViewer";
import type { MapView, WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import { MAP_KIND } from "@mygamingassistant/api-client/wow/types/worldMap";
import { zoneToWorld } from "@mygamingassistant/api-client/wow/worldMap/geometry";
import { loadWorldMap } from "@mygamingassistant/api-client/wow/worldMap/loadWorldMap";
import { worldToMap } from "@mygamingassistant/api-client/wow/worldMap/mapGeometry";
import { FULL_VIEW } from "@mygamingassistant/api-client/wow/worldMap/mapViewport";
import { mapSpotResult } from "../src/utils/mapSpotResult";
import { artToScreen, mapFrame } from "../src/utils/worldMapScreen";

const ELWYNN = 1429;
const frame = mapFrame(375, 500);
let data: WorldMapData;

beforeAll(async () => {
  data = await loadWorldMap();
});

const map = (id: number): MapView => {
  const found = data.maps.get(id);
  if (!found) throw new Error(`no map ${id}`);
  return found;
};
/** A zone's own percent on its map (as a map percent) and where that is on the canvas at the whole-map zoom. */
function onZone(zoneId: number, x: number, y: number) {
  const zone = data.zoneById.get(zoneId);
  const spot = zone && worldToMap(map(zoneId), zoneToWorld(zone, x, y));
  if (!spot) throw new Error("not on the map");
  return { spot, at: artToScreen(frame, FULL_VIEW, (spot.x / 100) * MAP_W, (spot.y / 100) * MAP_H) };
}

describe("a tap while choosing a spot", () => {
  it("sets the spot under it on a zone's map, as the map percent with one decimal", () => {
    const { spot, at } = onZone(ELWYNN, 42, 65);
    const result = mapSpotResult(data, map(ELWYNN), frame, FULL_VIEW, at);
    expect(result).toEqual({ kind: "spot", x: Number(spot.x.toFixed(1)), y: Number(spot.y.toFixed(1)) });
  });

  it("sets nothing on a continent or the world: a tap there opens the zone under it, or does nothing", () => {
    const continent = [...data.maps.values()].find((m) => m.kind === MAP_KIND.continent);
    const world = [...data.maps.values()].find((m) => m.parent === null);
    if (!continent || !world) throw new Error("no wide maps");
    for (const wide of [continent, world]) {
      for (let x = 5; x < 100; x += 10) {
        for (let y = 5; y < 100; y += 10) {
          const at = { x: (x / 100) * frame.frameWidth, y: (frame.height - frame.frameHeight) / 2 + (y / 100) * frame.frameHeight };
          expect(mapSpotResult(data, wide, frame, FULL_VIEW, at).kind).not.toBe("spot");
        }
      }
    }
  });

  it("has a zone to name for every zone and city map a spot can be set on", () => {
    const zoneViews = [...data.maps.values()].filter((m) => m.kind === MAP_KIND.zone || m.kind === MAP_KIND.city);
    expect(zoneViews.length).toBeGreaterThan(0);
    expect(zoneViews.filter((m) => !data.zoneById.has(m.id)).map((m) => m.name)).toEqual([]);
  });
});
