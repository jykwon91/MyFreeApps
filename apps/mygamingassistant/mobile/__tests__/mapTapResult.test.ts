import { FACTION, type MapView, type WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import { zoneToWorld } from "@mygamingassistant/api-client/wow/worldMap/geometry";
import { childrenOf, hitTestMap } from "@mygamingassistant/api-client/wow/worldMap/mapHitTest";
import { loadWorldMap } from "@mygamingassistant/api-client/wow/worldMap/loadWorldMap";
import { worldToMap } from "@mygamingassistant/api-client/wow/worldMap/mapGeometry";
import { FULL_VIEW } from "@mygamingassistant/api-client/wow/worldMap/mapViewport";
import { MAP_CANVAS } from "../src/constants/wowMap";
import type { MapPinTarget } from "../src/types/MapPinTarget";
import { MIN_TOUCH_TARGET } from "@platform/mobile";
import { mapTapResult } from "../src/utils/mapTapResult";
import { artToScreen, mapFrame } from "../src/utils/worldMapScreen";
import { defaultLayerPins } from "../test-support/continentPins";

const ELWYNN = 1429;
const frame = mapFrame(375, 500);
const PLAYER = { faction: FACTION.alliance, classId: "warlock", level: 10 } as const;
let data: WorldMapData;
let easternKingdoms: MapView;
let pins: MapPinTarget[];

beforeAll(async () => {
  data = await loadWorldMap();
  const map = [...data.maps.values()].find((m) => m.name === "Eastern Kingdoms");
  if (!map) throw new Error("no Eastern Kingdoms");
  easternKingdoms = map;
  pins = defaultLayerPins(data, easternKingdoms, frame, PLAYER);
});

/** Land in the continent's zones with no pin within reach, at the whole-map zoom: each spot with the zone it is in (sea in a zone's box is left out). */
function bareGround(): { zoneId: number; at: { x: number; y: number } }[] {
  const found: { zoneId: number; at: { x: number; y: number } }[] = [];
  for (const child of childrenOf(data, easternKingdoms.id)) {
    const zone = data.zoneById.get(child.id);
    if (!zone) continue;
    for (let x = 30; x <= 70; x += 10) {
      for (let y = 30; y <= 70; y += 10) {
        const on = worldToMap(easternKingdoms, zoneToWorld(zone, x, y));
        if (!on || hitTestMap(data, easternKingdoms.id, on.x, on.y).target?.id !== zone.id) continue;
        const at = { x: (on.x / 100) * frame.frameWidth, y: (frame.height - frame.frameHeight) / 2 + (on.y / 100) * frame.frameHeight };
        const free = pins.every((pin) => {
          const p = artToScreen(frame, FULL_VIEW, pin.px, pin.py);
          return Math.hypot(p.x - at.x, p.y - at.y) > MAP_CANVAS.hitRadius;
        });
        if (free) found.push({ zoneId: zone.id, at });
      }
    }
  }
  return found;
}

describe("a tap on the map", () => {
  it("draws the default layers' pins on a continent, as the website does", () => {
    expect(pins.length).toBeGreaterThan(0);
  });

  it("opens the zone under a tap on bare ground of a continent, with the default layers on", () => {
    const spots = bareGround();
    expect(spots.length).toBeGreaterThan(0);
    // Bare land in most of the continent's zones, not only one corner of it.
    expect(new Set(spots.map((spot) => spot.zoneId)).size).toBeGreaterThan(childrenOf(data, easternKingdoms.id).length / 2);
    for (const { zoneId, at } of spots) expect(mapTapResult(data, easternKingdoms, pins, frame, FULL_VIEW, at)).toEqual({ kind: "map", mapId: zoneId });
  });

  it("picks a pin or cluster within reach before the ground under it", () => {
    const pin = pins[0];
    const result = mapTapResult(data, easternKingdoms, pins, frame, FULL_VIEW, artToScreen(frame, FULL_VIEW, pin.px, pin.py));
    expect(result).toEqual(pin.members.length > 1 ? { kind: "cluster", members: pin.members } : { kind: "pin", id: pin.id });
  });

  it("lets go of the pick on a zone map's bare ground, and opens nothing", () => {
    const elwynn = data.maps.get(ELWYNN);
    if (!elwynn) throw new Error("no Elwynn map");
    expect(mapTapResult(data, elwynn, [], frame, FULL_VIEW, { x: 200, y: 250 })).toEqual({ kind: "clear" });
  });
});

describe("the tap area of a pin or cluster", () => {
  it("is a touch target across", () => {
    expect(MAP_CANVAS.hitRadius * 2).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  });

  it("leaves neighbouring clusters' areas apart", () => {
    expect(MAP_CANVAS.hitRadius * 2).toBeLessThanOrEqual(MAP_CANVAS.clusterSpacing);
  });
});
