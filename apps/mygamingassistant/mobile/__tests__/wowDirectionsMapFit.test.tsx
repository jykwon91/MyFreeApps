import type { MapFit, MapRoute, MapStop } from "@mygamingassistant/api-client/wow/worldMap/mapLayers";
import { STEP_KIND } from "@mygamingassistant/api-client/wow/worldMap/directions";
import { buildPlaces } from "@mygamingassistant/api-client/wow/worldMap/places";
import { ENDPOINT_KIND, PICK_TARGET, resolveEndpoint, type ResolvedEnd } from "@mygamingassistant/api-client/wow/worldMap/trip";
import { loadWorldMap } from "@mygamingassistant/api-client/wow/worldMap/loadWorldMap";
import { FACTION, type WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import { renderHook } from "@testing-library/react-native";
import { DIRECTIONS_VIEW } from "../src/constants/wowDirections";
import { useDirectionsMapFit } from "../src/hooks/useDirectionsMapFit";
import type { DirectionsLookState } from "../src/types/DirectionsLookState";
import type { DirectionsMapFitScreen } from "../src/types/DirectionsMapFitScreen";

const ELWYNN = 1429;
const STORMWIND = 1453;
const ROUTE_KEY = "route one";
const fits: MapFit[] = [];
const fitDirectionsMap = jest.fn((fit: MapFit) => void fits.push(fit));
const noop = () => undefined;
const LOOK: DirectionsLookState = { view: DIRECTIONS_VIEW.map, step: null, fitRequest: 0, setView: noop, setStep: noop, showStep: noop, reset: noop };

let data: WorldMapData;
let pin: ResolvedEnd;
let city: ResolvedEnd;
let goldshire: ResolvedEnd;

interface TripState {
  to: ResolvedEnd;
  /** A route with stops, or none to draw. */
  withStops: boolean;
  picking?: DirectionsMapFitScreen["planner"]["picking"];
}

function resolve(zoneId: number, x: number, y: number): ResolvedEnd {
  const end = resolveEndpoint({ kind: ENDPOINT_KIND.point, zoneId, x, y }, data, buildPlaces(data), FACTION.alliance);
  if (!end) throw new Error("no end");
  return end;
}

function screenFor({ to, withStops, picking = null }: TripState): DirectionsMapFitScreen {
  const stop: MapStop = { world: pin.route.world, zoneId: ELWYNN, number: 1, label: "Walk", kind: STEP_KIND.walk };
  const route: MapRoute = {
    origin: { world: goldshire.route.world, zoneId: ELWYNN, label: goldshire.title },
    destination: { world: to.route.world, zoneId: to.route.place.zoneId, label: to.title },
    stops: withStops ? [stop] : [],
  };
  return { planner: { route, to, isPlanning: false, picking }, fitDirectionsMap };
}

async function render(first: TripState) {
  const hook = await renderHook((state: TripState) => useDirectionsMapFit(data, screenFor(state), LOOK, null, ROUTE_KEY), { initialProps: first });
  return hook;
}

beforeAll(async () => {
  data = await loadWorldMap();
  pin = resolve(ELWYNN, 60, 60);
  goldshire = resolve(ELWYNN, 42, 65);
  const places = buildPlaces(data);
  const place = places.find((each) => each.zoneId === STORMWIND);
  const resolved = place ? resolveEndpoint({ kind: ENDPOINT_KIND.place, placeId: place.id }, data, places, FACTION.alliance) : null;
  if (!resolved) throw new Error("no city");
  city = resolved;
});

beforeEach(() => {
  fits.length = 0;
  fitDirectionsMap.mockClear();
});

describe("Directions' map with no route to draw", () => {
  it("looks at the pin of a spot destination, as Directions opened from a card does", async () => {
    await render({ to: pin, withStops: false });
    expect(fits).toHaveLength(1);
    expect(fits[0]).toMatchObject({ mapId: ELWYNN, points: [pin.route.world] });
  });

  it("looks at the whole zone of a city destination", async () => {
    await render({ to: city, withStops: false });
    expect(fits).toHaveLength(1);
    expect(fits[0]).toMatchObject({ mapId: city.route.place.zoneId, points: [] });
  });

  it("fits the route again when it comes back after a trip with none to draw", async () => {
    const hook = await render({ to: pin, withStops: true });
    expect(fits).toHaveLength(1);
    await hook.rerender({ to: city, withStops: false });
    expect(fits).toHaveLength(2);
    await hook.rerender({ to: pin, withStops: true });
    expect(fits).toHaveLength(3);
    expect(fits[2].points.length).toBeGreaterThan(2);
  });

  it("looks at the destination again when it comes back after a route", async () => {
    const hook = await render({ to: city, withStops: false });
    await hook.rerender({ to: city, withStops: true });
    await hook.rerender({ to: city, withStops: false });
    expect(fits.filter((fit) => fit.points.length === 0)).toHaveLength(2);
  });

  it("lands no zoom during a pick or after Cancel when the route settles to none while choosing", async () => {
    const hook = await render({ to: pin, withStops: false, picking: PICK_TARGET.start });
    expect(fits).toHaveLength(0);
    await hook.rerender({ to: pin, withStops: false, picking: null });
    expect(fits).toHaveLength(0);
  });
});
