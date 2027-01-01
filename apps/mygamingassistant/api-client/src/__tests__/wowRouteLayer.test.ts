import { beforeAll, describe, expect, it } from "vitest";
import { ROUTE_LAYER_COPY } from "../wow/data/worldMap/directionsCopy";
import { ROUTE_LEG_DASH } from "../wow/data/worldMap/routeStyle";
import { FACTION, type WorldMapData } from "../wow/types/worldMap";
import { ALL_FLIGHTS, planDirections, STEP_KIND } from "../wow/worldMap/directions";
import { loadWorldMap } from "../wow/worldMap/loadWorldMap";
import { directionStops, type MapRoute } from "../wow/worldMap/mapLayers";
import { buildPlaces, type Place } from "../wow/worldMap/places";
import { legFit, routeFit } from "../wow/worldMap/routeFits";
import { routeDrawing, routePointList, scaledDashOf } from "../wow/worldMap/routeLayer";
import { ENDPOINT_KIND, resolveEndpoint } from "../wow/worldMap/trip";

const ELWYNN = 1429;
let data: WorldMapData;
let places: Place[];

beforeAll(async () => {
  data = await loadWorldMap();
  places = buildPlaces(data);
});

function routeBetween(fromName: string, toName: string, highlight: number | null = null): MapRoute {
  const end = (name: string) => {
    const place = places.find((p) => p.name === name);
    const resolved = place && resolveEndpoint({ kind: ENDPOINT_KIND.place, placeId: place.id }, data, places, FACTION.alliance);
    if (!resolved) throw new Error(`no place ${name}`);
    return resolved;
  };
  const from = end(fromName);
  const to = end(toName);
  const directions = planDirections(from.route, to.route, FACTION.alliance, data, ALL_FLIGHTS);
  return {
    origin: { world: from.route.world, zoneId: from.route.place.zoneId, label: from.title },
    destination: { world: to.route.world, zoneId: to.route.place.zoneId, label: to.title },
    stops: directionStops(directions, data),
    highlight,
  };
}

describe("routeDrawing", () => {
  it("draws no legs and no start before the trip has one, and B alone", () => {
    const route: MapRoute = { ...routeBetween("Goldshire", "Stormwind City"), origin: null, stops: [] };
    const drawing = routeDrawing(data.maps.get(data.worldMapId)!, route);
    expect(drawing.legs).toEqual([]);
    expect(drawing.a).toBeNull();
    expect(drawing.b?.end.label).toBe(route.destination.label);
  });

  it("draws a leg per step, numbered in order, with the highlighted one last", () => {
    const route = routeBetween("Stormwind City", "Darnassus", 1);
    const map = data.maps.get(data.worldMapId)!;
    const numbers = routeDrawing(map, route).legs.map((leg) => leg.number);
    expect(numbers.length).toBeGreaterThan(1);
    expect(numbers[numbers.length - 1]).toBe(1);
    expect([...numbers].sort((a, b) => a - b)).toEqual(route.stops.map((stop) => stop.number));
  });

  it("leaves B's own mark to the stop that stands on it, and draws every other stop", () => {
    const route = routeBetween("Stormwind City", "Darnassus");
    const drawing = routeDrawing(data.maps.get(data.worldMapId)!, route);
    expect(route.stops.length).toBeGreaterThan(1);
    expect(drawing.stops.length).toBe(route.stops.length - 1);
    expect(drawing.stops.map((s) => s.stop.number)).not.toContain(route.stops[route.stops.length - 1].number);
  });

  it("draws only what this map shows: a route across continents has legs and marks on the world map and some of them on a continent", () => {
    const route = routeBetween("Stormwind City", "Darnassus");
    const world = routeDrawing(data.maps.get(data.worldMapId)!, route);
    const kinds = new Set(route.stops.map((stop) => stop.kind));
    expect(kinds.has(STEP_KIND.boat)).toBe(true);
    expect(world.legs.length).toBe(route.stops.length);
    const eastern = routeDrawing(data.maps.get(data.maps.get(ELWYNN)!.parent!)!, route);
    expect(eastern.legs.length).toBeLessThan(world.legs.length);
    expect(eastern.b).toBeNull();
    expect(eastern.a).not.toBeNull();
  });
});

describe("scaledDashOf", () => {
  it("is solid for a walk and dashes that shrink with the zoom for the rest", () => {
    expect(scaledDashOf(STEP_KIND.walk, 4)).toBeUndefined();
    expect(scaledDashOf(STEP_KIND.fly, 2)).toEqual(ROUTE_LEG_DASH.fly?.map((n) => n / 2));
    expect(scaledDashOf(STEP_KIND.boat, 1)).toEqual([2, 10]);
  });
});

describe("routePointList", () => {
  it("writes a leg's points to a tenth, as an SVG polyline's points", () => {
    expect(routePointList([{ px: 1, py: 2.25 }, { px: 30.04, py: 4 }])).toBe("1.0,2.3 30.0,4.0");
    expect(routePointList([])).toBe("");
  });
});

describe("the marks' letters", () => {
  it("are A for the start and B for the destination", () => {
    expect([ROUTE_LAYER_COPY.startMark, ROUTE_LAYER_COPY.endMark]).toEqual(["A", "B"]);
  });
});

describe("route fits", () => {
  it("fits the whole route on the smallest map holding every point, and nothing before it has a start", () => {
    const route = routeBetween("Goldshire", "Stormwind City");
    const fit = routeFit(data, route, 7);
    expect(fit?.nonce).toBe(7);
    expect(fit?.points).toHaveLength(route.stops.length + 2);
    expect(routeFit(data, { ...route, origin: null }, 1)).toBeNull();
  });

  it("fits a route between continents on a map above both", () => {
    const route = routeBetween("Stormwind City", "Darnassus");
    expect(routeFit(data, route, 1)?.mapId).toBe(data.worldMapId);
  });

  it("fits one leg: from the stop before it (or A) to its end, with its path", () => {
    const route = routeBetween("Stormwind City", "Darnassus");
    const first = legFit(data, route, 1, 3);
    const stop = route.stops[0];
    expect(first?.points[0]).toEqual(route.origin?.world);
    expect(first?.points[first.points.length - 1]).toEqual(stop.world);
    const second = legFit(data, route, 2, 3);
    expect(second?.points[0]).toEqual(route.stops[0].world);
  });

  it("has no fit for a step the route doesn't have", () => {
    const route = routeBetween("Goldshire", "Stormwind City");
    expect(legFit(data, route, route.stops.length + 1, 1)).toBeNull();
  });
});
