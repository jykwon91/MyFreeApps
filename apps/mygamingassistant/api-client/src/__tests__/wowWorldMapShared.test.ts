import { beforeAll, describe, expect, it } from "vitest";
import { FIT_FILL, FOCUS_SCALE, MAP_H, MAP_W } from "../wow/data/worldMap/mapViewer";
import { mapArtPath, mapHighlightPath } from "../wow/lib/worldMap/mapArtPath";
import { npcDirectionsHref, npcMapHref } from "../wow/lib/worldMap/npcMapHref";
import { poiSideBadge } from "../wow/lib/worldMap/poiSideBadge";
import { WORLD_MAP_COPY } from "../wow/data/worldMap/worldMapCopy";
import { percentToArtPixel, worldToArtPixel } from "../wow/worldMap/artPixel";
import { parseEndpoint } from "../wow/worldMap/trip";
import { worldToMap } from "../wow/worldMap/mapGeometry";
import { findLinkedPoi } from "../wow/worldMap/search";
import { FACTION, MAP_KIND, POI_KIND, type MapPoi, type WorldMapData } from "../wow/types/worldMap";
import { fitTarget } from "../wow/worldMap/fitTarget";
import { zoneToWorld } from "../wow/worldMap/geometry";
import { instanceLevelLine } from "../wow/worldMap/instanceLevelLine";
import { loadWorldMap } from "../wow/worldMap/loadWorldMap";
import type { MapMarker } from "../wow/worldMap/mapLayers";
import { panelMarkers } from "../wow/worldMap/panelMarkers";
import { buildPlaces, type Place } from "../wow/worldMap/places";
import { ENDPOINT_KIND, endpointFit, poiFit, resolveEndpoint } from "../wow/worldMap/trip";
import { typedWhere } from "../wow/worldMap/typedWhere";
import { viewedMap, viewedMapId } from "../wow/worldMap/viewedMap";
import { whereSentence } from "../wow/worldMap/whereSentence";
import { buildWorldMapModel } from "../wow/worldMap/worldMapModel";

const ELWYNN = 1429;
const WESTFALL = 1436;

let data: WorldMapData;
let places: Place[];

beforeAll(async () => {
  data = await loadWorldMap();
  places = buildPlaces(data);
});

function poiNamed(name: string): MapPoi {
  const poi = [...data.pois, ...data.questGivers, ...data.instances].find((p) => p.name === name);
  if (!poi) throw new Error(`${name} isn't in the data`);
  return poi;
}

function layerMarker(id: string): MapMarker {
  return { id, world: zoneToWorld(data.zoneById.get(ELWYNN)!, 40, 60), label: id, className: "fill-sky-500", zoneId: ELWYNN };
}

describe("the map on screen", () => {
  it("is the one asked for, else the player's zone, else the world map", () => {
    expect(viewedMapId(data, ELWYNN, WESTFALL)).toBe(WESTFALL);
    expect(viewedMapId(data, ELWYNN, 0)).toBe(ELWYNN);
    expect(viewedMapId(data, null, Number.NaN)).toBe(data.worldMapId);
    expect(viewedMapId(data, -1, -1)).toBe(data.worldMapId);
  });
});

describe("the markers a map draws", () => {
  const model = () =>
    buildWorldMapModel(data, {
      faction: "A",
      classId: "warlock",
      zoneId: ELWYNN,
      level: 10,
      position: { x: 42, y: 65 },
      findFilterId: "class_trainer",
      showAllClasses: false,
      includeOtherFaction: false,
      selectedPoiId: null,
    });

  it("on a zone, the results first and then the layers, each once", () => {
    const zone = data.maps.get(ELWYNN)!;
    const shown = panelMarkers({ data, map: zone, model: model(), layerMarkers: [layerMarker("layer")], searchMarkers: null, selectedPoiId: null });
    expect(shown[shown.length - 1].id).toBe("layer");
    expect(shown.length).toBeGreaterThan(1);
    expect(new Set(shown.map((m) => m.id)).size).toBe(shown.length);
  });

  it("on a continent, only the layers", () => {
    const continent = [...data.maps.values()].find((m) => m.kind === MAP_KIND.continent)!;
    expect(panelMarkers({ data, map: continent, model: model(), layerMarkers: [layerMarker("layer")], searchMarkers: null, selectedPoiId: null }).map((m) => m.id)).toEqual(["layer"]);
  });

  it("with a search shown, its matches and the chosen one in place of the layers", () => {
    const zone = data.maps.get(ELWYNN)!;
    const chosen = poiNamed("Maximillian Crowe");
    const shown = panelMarkers({ data, map: zone, model: model(), layerMarkers: [layerMarker("layer")], searchMarkers: [layerMarker("hit")], selectedPoiId: chosen.id });
    expect(shown.map((m) => m.id)).toEqual(["hit", chosen.id]);
  });

  it("before you've said where you are, the chosen one and the layers", () => {
    const zone = data.maps.get(ELWYNN)!;
    const chosen = poiNamed("Maximillian Crowe");
    expect(panelMarkers({ data, map: zone, model: null, layerMarkers: [layerMarker("layer")], searchMarkers: null, selectedPoiId: chosen.id }).map((m) => m.id)).toEqual([chosen.id, "layer"]);
  });
});

describe("where a map zooms to show points", () => {
  const zone = () => data.maps.get(ELWYNN)!;
  const at = (x: number, y: number) => zoneToWorld(data.zoneById.get(ELWYNN)!, x, y);

  it("zooms in on one point as far as show-on-map does", () => {
    const target = fitTarget(zone(), [at(40, 60)]);
    expect(target?.scale).toBe(FOCUS_SCALE);
    expect(target?.x).toBeCloseTo(0.4, 1);
    expect(target?.y).toBeCloseTo(0.6, 1);
  });

  it("fits several points into most of the map, never past the limit given", () => {
    const target = fitTarget(zone(), [at(20, 20), at(60, 40)]);
    expect(target?.scale).toBeCloseTo(FIT_FILL / 0.4, 1);
    expect(fitTarget(zone(), [at(40, 40), at(41, 41)], 3)?.scale).toBe(3);
  });

  it("shows the whole map for points that aren't on it", () => {
    expect(fitTarget(zone(), [])).toBeNull();
    expect(fitTarget(data.maps.get(ELWYNN)!, [zoneToWorld(data.zoneById.get(1411)!, 50, 50)])).toBeNull();
  });
});

describe("where a link's destination is on the map", () => {
  it("an NPC: its zone, zoomed in on it", () => {
    const poi = poiNamed("Maximillian Crowe");
    const end = resolveEndpoint({ kind: ENDPOINT_KIND.npc, poiId: poi.id }, data, places, "A")!;
    const fit = endpointFit(data, end);
    expect(fit?.mapId).toBe(poi.zone);
    expect(fit?.points).toHaveLength(1);
  });

  it("a whole zone: that map, not zoomed in", () => {
    const zone = places.find((p) => p.zoneId === WESTFALL && p.name === "Westfall")!;
    const end = resolveEndpoint({ kind: ENDPOINT_KIND.place, placeId: zone.id }, data, places, "A")!;
    expect(endpointFit(data, end)).toMatchObject({ mapId: WESTFALL, points: [] });
  });
});

describe("Where are you?", () => {
  it("suggests the places a name could be, with the spot typed after it", () => {
    const typed = typedWhere("Goldshire 42.1, 65.9", data, places);
    expect(typed.suggestions.map((p) => p.name)).toContain("Goldshire");
    expect(typed.position).toEqual({ x: 42.1, y: 65.9 });
    expect(typed.didYouMean).toBeNull();
  });

  it("offers the right spelling of a misspelt place", () => {
    const typed = typedWhere("tirisfal glaeds", data, places);
    expect(typed.didYouMean).toBe("Tirisfal Glades");
    expect(typed.fixedText).toBe("Tirisfal Glades");
  });

  it("suggests nothing for bare coordinates", () => {
    expect(typedWhere("42.1, 65.9", data, places).suggestions).toEqual([]);
  });

  it("says where you are in words", () => {
    expect(whereSentence(data, places, null, null, false)).toBe("Not set yet — type where you are, or pick your zone.");
    expect(whereSentence(data, places, ELWYNN, null, false)).toBe("You're in Elwynn Forest — measuring from the middle of the map.");
    expect(whereSentence(data, places, ELWYNN, { x: 42.1, y: 65.9 }, false)).toMatch(/^You're near Goldshire.* · 42\.1, 65\.9 on the Elwynn Forest map\.$/);
    expect(whereSentence(data, places, ELWYNN, { x: 42.1, y: 65.9 }, true)).toMatch(/^You're around Goldshire.*\(the middle of town\)\.$/);
  });
});

describe("a dungeon's level line", () => {
  it("names its level, when it opens and how it fits you", () => {
    const deadmines: MapPoi = { ...data.instances[0], levelMin: 17, levelMax: 17, requiredLevel: 10 };
    expect(instanceLevelLine(deadmines, null)).toEqual({ text: expect.stringMatching(/ in Forever · opens at level 10$/), band: null });
    expect(instanceLevelLine(deadmines, 5).text).toMatch(/ — too low to enter yet$/);
    expect(instanceLevelLine(deadmines, 17).band).not.toBeNull();
    expect(instanceLevelLine({ ...deadmines, levelMin: undefined }, 20)).toEqual({ text: "Level not known yet", band: null });
  });
});

describe("npcDirectionsHref", () => {
  it("opens the World Map's directions to the NPC, and the trip reads its destination back", () => {
    const href = npcDirectionsHref(5482);
    expect(href).toBe("/wow-forever/map?to=npc:5482&dir=1");
    const params = new URLSearchParams(href.split("?")[1]);
    expect(parseEndpoint(params.get("to"))).toEqual({ kind: "npc", poiId: "5482" });
    expect(params.get("dir")).toBe("1");
  });
});

describe("npcMapHref", () => {
  it("opens the World Map on an NPC its link finds", () => {
    const crowe = [...data.poiById.values()].find((poi) => poi.name === "Maximillian Crowe");
    if (!crowe?.npcId) throw new Error("no Maximillian Crowe");
    const href = npcMapHref(crowe.npcId);
    expect(href).toBe(`/wow-forever/map?npc=${crowe.npcId}`);
    expect(findLinkedPoi(new URLSearchParams(href.split("?")[1]).get("npc") ?? "", data)?.name).toBe("Maximillian Crowe");
  });

  it("names the zone of an NPC standing in more than one, and the link finds the spawn there", () => {
    const spawns = [...data.pois, ...data.questGivers];
    const spread = spawns.find((poi) => spawns.some((other) => other.npcId === poi.npcId && other.zone !== poi.zone));
    const zones = [...new Set(spawns.filter((poi) => poi.npcId === spread?.npcId).map((poi) => poi.zone))];
    if (!spread?.npcId || zones.length < 2) throw new Error("no NPC standing in two zones");
    for (const zone of zones) {
      const params = new URLSearchParams(npcMapHref(spread.npcId, zone).split("?")[1]);
      expect(params.get("m")).toBe(String(zone));
      expect(findLinkedPoi(params.get("npc") ?? "", data, Number(params.get("m")))?.zone).toBe(zone);
    }
    expect(findLinkedPoi(String(spread.npcId), data, -1)?.zone).toBe(zones[0]);
  });
});

describe("poiSideBadge", () => {
  const poi = (patch: Partial<MapPoi>): MapPoi => ({ ...data.pois[0], ...patch });

  it("marks a neutral town's service and a quest giver both factions can use", () => {
    expect(poiSideBadge(poi({ faction: FACTION.neutral, kind: POI_KIND.service }), FACTION.alliance)).toEqual({ side: WORLD_MAP_COPY.neutralTown, isOtherFaction: false });
    expect(poiSideBadge(poi({ faction: FACTION.neutral, kind: POI_KIND.questGiver }), FACTION.horde)).toEqual({ side: WORLD_MAP_COPY.bothFactions, isOtherFaction: false });
  });

  it("marks the other faction's place, and nothing on your own", () => {
    expect(poiSideBadge(poi({ faction: FACTION.horde, kind: POI_KIND.service }), FACTION.alliance)).toEqual({ side: null, isOtherFaction: true });
    expect(poiSideBadge(poi({ faction: FACTION.alliance, kind: POI_KIND.service }), FACTION.alliance)).toEqual({ side: null, isOtherFaction: false });
  });
});

describe("the map art's paths and pixels", () => {
  it("names the website's map pictures by map id", () => {
    expect(mapArtPath(1429)).toBe("/wow-maps/1429.webp");
    expect(mapHighlightPath(1429)).toBe("/wow-maps/highlight/1429.webp");
  });

  it("turns a map percent into a pixel of the art, and a world point on a map into the same", () => {
    expect(percentToArtPixel(50, 25)).toEqual({ px: MAP_W / 2, py: MAP_H / 4 });
    const elwynn = data.maps.get(1429);
    const zone = data.zoneById.get(1429);
    if (!elwynn || !zone) throw new Error("no Elwynn Forest");
    const world = zoneToWorld(zone, 40, 60);
    const at = worldToMap(elwynn, world);
    expect(worldToArtPixel(elwynn, world)).toEqual(at && percentToArtPixel(at.x, at.y));
  });
});

describe("poiFit and viewedMap", () => {
  it("zooms in on one NPC on its zone's map", () => {
    const crowe = [...data.poiById.values()].find((poi) => poi.name === "Maximillian Crowe");
    const zone = crowe && data.zoneById.get(crowe.zone);
    if (!crowe || !zone) throw new Error("no Maximillian Crowe");
    expect(poiFit(data, crowe)).toEqual({ mapId: crowe.zone, points: [zoneToWorld(zone, crowe.x, crowe.y)], nonce: expect.any(Number) });
    expect(poiFit(data, { ...crowe, zone: -1 })).toBeNull();
  });

  it("gives the map viewedMapId names, and fails loud on data with no world map", () => {
    expect(viewedMap(data, null, 1429).id).toBe(1429);
    expect(viewedMap(data, null, Number.NaN).id).toBe(data.worldMapId);
    expect(() => viewedMap({ ...data, maps: new Map() }, null, 1429)).toThrow(/no map/);
  });
});
