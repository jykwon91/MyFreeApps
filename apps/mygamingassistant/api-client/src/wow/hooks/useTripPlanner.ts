import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { DIR_PARAM, MAP_PARAM } from "../data/worldMap/mapUrlParams";
import type { PlayerSettings } from "./usePlayerSettings";
import { useTrip, type TripChange } from "./useTrip";
import { useWalkGraphs, WALK_STATUS, type WalkStatus } from "./useWalkGraphs";
import { useWowSearchParams } from "./useWowSearchParams";
import type { PlayerFaction, WorldMapData, WorldPoint } from "../types/worldMap";
import { planDirections, type Directions, type TravelOptions } from "../worldMap/directions";
import type { PlanCache } from "../types/planCache";
import { cachedPlan, hasPlan } from "../worldMap/planCache";
import { directionStops, type MapFit, type MapRoute } from "../worldMap/mapLayers";
import type { Place } from "../worldMap/places";
import {
  commonMap,
  endpointFit,
  ENDPOINT_KIND,
  formatEndpoint,
  myLocationEnd,
  myLocationPoint,
  MY_LOCATION,
  PICK_TARGET,
  pointTitle,
  resolveEndpoint,
  type Endpoint,
  type PickTarget,
  type ResolvedEnd,
  type TripStart,
} from "../worldMap/trip";
import type { WorldMapModel } from "../worldMap/worldMapModel";

/** Where a change to the trip moves the screen reader's (and keyboard's) place to. */
export const PLANNER_FOCUS = {
  search: "search",
  destinationDirections: "destinationDirections",
  fromField: "fromField",
  directionsHeading: "directionsHeading",
} as const;
export type PlannerFocus = (typeof PLANNER_FOCUS)[keyof typeof PLANNER_FOCUS];

/** What an app does when the trip changes beyond the state: the website moves focus and scrolls; the phone's screens place their own. */
export interface PlannerEffects {
  focus: (target: PlannerFocus) => void;
  /** Directions were opened from a result row: bring them into view. */
  revealDirections: () => void;
}

interface TripPlannerInput {
  data: WorldMapData | null;
  places: readonly Place[];
  faction: PlayerFaction;
  /** Which flight paths routes may use. */
  travel: TravelOptions;
  model: WorldMapModel | null;
  updateSettings: (patch: Partial<PlayerSettings>) => void;
  effects?: PlannerEffects;
  /** Trip changes replace the address instead of adding a step to Back's history (the phone: Back leaves the screen). */
  replaceHistory?: boolean;
  /** A linked trip (`?to=`) zooms the map to it when the page opens (default). The phone's screen does that itself, for a link that isn't directions. */
  fitLinkedTrip?: boolean;
  /** A page opened with `?dir=1` shows the directions (default). The phone's links to the map say "Show on map", so it ignores the one it was opened with until the player opens directions. */
  openLinkedDirections?: boolean;
  /**
   * Plan routes after the screen has drawn the change, and only once the walk graphs are in, never inside a tap (the phone: a
   * search takes a good part of a second on its processor). The zoom for a trip then doesn't wait for the route's stops.
   */
  planInBackground?: boolean;
}

export interface TripPlanner {
  to: ResolvedEnd | null;
  toKey: string;
  from: ResolvedEnd | null;
  fromKey: string;
  fromIsMe: boolean;
  /** The trip's To doesn't exist on the map (a stale link). */
  linkMissing: boolean;
  directionsOpen: boolean;
  /** undefined until directions are open with a start; null when nothing connects the ends. */
  directions: Directions | null | undefined;
  /** The route is still being worked out (`planInBackground`): the steps are not yet the ones for the trip. */
  isPlanning: boolean;
  /** The walk graphs behind the directions' walking steps. */
  walkStatus: WalkStatus;
  retryWalk: () => void;
  /** Highlight a step's leg on the map (null: none). */
  highlightStep: (step: number | null) => void;
  /** "Near Goldshire" for the saved location; null when there isn't one. */
  myLocationLabel: string | null;
  route: MapRoute | null;
  fit: MapFit | null;
  clearFit: () => void;
  picking: PickTarget | null;
  setTo: (end: TripStart) => void;
  setFrom: (end: TripStart) => void;
  openDirections: () => void;
  /** A result row's "Directions": it becomes To and the directions open. */
  directionsTo: (poiId: string) => void;
  closeDirections: () => void;
  clear: () => void;
  swap: () => void;
  chooseOnMap: (target: PickTarget) => void;
  pickPoint: (zoneId: number, x: number, y: number) => void;
  cancelPick: () => void;
  setAsMyLocation: () => void;
}

/**
 * The route planner's state and actions: the trip (in the URL) resolved
 * against the map data, the directions between its ends, what the map
 * draws for it, and where the map looks when it changes.
 */
export function useTripPlanner({ data, places, faction, travel, model, updateSettings, effects, replaceHistory = false, fitLinkedTrip = true, openLinkedDirections = true, planInBackground = false }: TripPlannerInput): TripPlanner {
  const trip = useTrip();
  const [params] = useWowSearchParams();
  // A `?dir=1` the page opened with that this app ignores, until the player opens directions themselves.
  const [ignoredLinkedDirections] = useState(() => !openLinkedDirections && params.get(DIR_PARAM) === "1");
  const [playerOpenedDirections, setPlayerOpenedDirections] = useState(false);
  const isOpen = trip.directionsOpen && (!ignoredLinkedDirections || playerOpenedDirections);
  const { change: changeTrip } = trip;
  const change = useCallback(
    (patch: TripChange, options: { replace?: boolean } = {}) => changeTrip(patch, { replace: replaceHistory || options.replace }),
    [changeTrip, replaceHistory],
  );
  const [fit, setFit] = useState<MapFit | null>(null);
  const [picking, setPicking] = useState<PickTarget | null>(null);
  const [highlight, setHighlight] = useState<number | null>(null);

  const resolve = useCallback(
    (end: TripStart | null): ResolvedEnd | null => {
      if (!data || !end) return null;
      if (end !== MY_LOCATION) return resolveEndpoint(end, data, places, faction);
      return model ? myLocationEnd(model.playerEnd, places, data) : null;
    },
    [data, places, faction, model],
  );

  const to = useMemo(() => resolve(trip.to), [resolve, trip.to]);
  const from = useMemo(() => resolve(trip.from), [resolve, trip.from]);
  const walk = useWalkGraphs(
    isOpen && from && to ? [from.route.world.continent, to.route.world.continent] : [],
  );
  const walkGraphs = walk.graphs;
  // A route is planned once for these options and graphs, however many times the zoom and the steps ask for it.
  const planning = useMemo(() => {
    const planned: PlanCache = new Map();
    return {
      planned,
      plan: (start: ResolvedEnd | null, end: ResolvedEnd | null) =>
        data && start && end
          ? cachedPlan(planned, start.route, end.route, () => planDirections(start.route, end.route, faction, data, travel, walkGraphs))
          : undefined,
    };
  }, [data, faction, travel, walkGraphs]);
  const { plan } = planning;
  // In the background the route waits for the graphs, then for the change to be drawn: the steps show their outline meanwhile.
  const isWaitingForGraphs = planInBackground && walk.status === WALK_STATUS.loading;
  const wanted = useMemo(() => ({ isOpen: isOpen && !isWaitingForGraphs, plan, from, to }), [isOpen, isWaitingForGraphs, plan, from, to]);
  const deferred = useDeferredValue(wanted);
  // Behind only if the route wanted isn't planned yet: one planned already (by the zoom, or a swap back, or before directions were
  // closed) is a lookup, so the steps are for the trip the boxes show at once, never the deferred one.
  const isRouteKnown = Boolean(from && to && hasPlan(planning.planned, from.route, to.route));
  const planned = planInBackground && !isRouteKnown ? deferred : wanted;
  const directions = useMemo(() => (planned.isOpen ? planned.plan(planned.from, planned.to) : undefined), [planned]);
  const isPlanning = planInBackground && isOpen && (isWaitingForGraphs || planned !== wanted);

  const route = useMemo<MapRoute | null>(() => {
    if (!data || !to) return null;
    const origin = isOpen && from ? { world: from.route.world, zoneId: from.route.place.zoneId, label: from.title } : null;
    return {
      origin,
      destination: { world: to.route.world, zoneId: to.route.place.zoneId, label: to.title },
      // The steps drawn while the route is worked out are the last trip's: they put none of its stops on the map.
      stops: origin && !isPlanning ? directionStops(directions ?? null, data) : [],
      highlight,
    };
  }, [data, to, from, isOpen, directions, highlight, isPlanning]);

  /** Where the map looks for the trip: the destination's map, or with directions open the smallest map holding the whole route. */
  const fitFor = useCallback(
    (end: ResolvedEnd | null, start: ResolvedEnd | null, open: boolean): MapFit | null => {
      if (!data || !end) return null;
      if (!open || !start) return endpointFit(data, end);
      const stops = planInBackground ? [] : directionStops(plan(start, end) ?? null, data).map((s) => s.world);
      const points: WorldPoint[] = [start.route.world, end.route.world, ...stops];
      const mapId = commonMap(data, start.route.place.zoneId, end.route.place.zoneId, points);
      return data.maps.has(mapId) ? { mapId, points, nonce: Date.now() } : null;
    },
    [data, plan, planInBackground],
  );

  /** Fit the map to the trip; the map to put in the URL with the trip change. */
  function show(end: ResolvedEnd | null, start: ResolvedEnd | null, open: boolean): number | undefined {
    const next = fitFor(end, start, open);
    setFit(next);
    return next?.mapId;
  }

  // A linked trip (`?to=` / `?npc=` / a shared URL) opens on it once; after that the page is the player's.
  const [linkShown, setLinkShown] = useState(false);
  const [linkMapId, setLinkMapId] = useState<number | null>(null);
  if (to && !linkShown) {
    setLinkShown(true);
    const linkFit = params.has(MAP_PARAM) || !fitLinkedTrip ? null : fitFor(to, from, isOpen);
    setFit(linkFit);
    setLinkMapId(linkFit?.mapId ?? null);
  }
  if (linkMapId !== null && params.has(MAP_PARAM)) setLinkMapId(null);
  // ...and puts its map in the URL, so Back and sharing keep it.
  useEffect(() => {
    if (linkMapId !== null) change({ mapId: linkMapId }, { replace: true });
  }, [linkMapId, change]);

  function setTo(end: TripStart) {
    const next: Endpoint | null = end === MY_LOCATION ? (model && myLocationPoint(model.playerEnd)) : end;
    const resolved = resolve(next);
    if (!next || !resolved) return;
    setLinkShown(true);
    setPicking(null);
    change({ to: next, mapId: show(resolved, from, isOpen) });
    if (!isOpen) effects?.focus(PLANNER_FOCUS.destinationDirections);
  }

  function setFrom(end: TripStart) {
    setPicking(null);
    setPlayerOpenedDirections(true);
    change({ from: end, directions: true, mapId: show(to, resolve(end), true) });
  }

  function openDirections() {
    setPlayerOpenedDirections(true);
    change({ directions: true, mapId: show(to, from, true) });
    effects?.focus(from ? PLANNER_FOCUS.directionsHeading : PLANNER_FOCUS.fromField);
  }

  function directionsTo(poiId: string) {
    const end: Endpoint = { kind: ENDPOINT_KIND.npc, poiId };
    const resolved = resolve(end);
    if (!resolved) return;
    setLinkShown(true);
    setPicking(null);
    setPlayerOpenedDirections(true);
    change({ to: end, directions: true, mapId: show(resolved, from, true) });
    effects?.focus(from ? PLANNER_FOCUS.directionsHeading : PLANNER_FOCUS.fromField);
    effects?.revealDirections();
  }

  function closeDirections() {
    setPicking(null);
    change({ directions: false, mapId: show(to, null, false) });
    effects?.focus(PLANNER_FOCUS.destinationDirections);
  }

  function clear() {
    setPicking(null);
    change({ to: null });
    effects?.focus(PLANNER_FOCUS.search);
  }

  function swap() {
    if (!trip.to || !from) return;
    const newTo: Endpoint | null = trip.from === MY_LOCATION ? (model && myLocationPoint(model.playerEnd)) : trip.from;
    if (!newTo) return;
    change({ from: trip.to, to: newTo, mapId: show(resolve(newTo), to, true) }, { replace: true });
  }

  function pickPoint(zoneId: number, x: number, y: number) {
    const end: Endpoint = { kind: ENDPOINT_KIND.point, zoneId, x, y };
    if (picking === PICK_TARGET.start) setFrom(end);
    else setTo(end);
  }

  function setAsMyLocation() {
    if (!from) return;
    const { zoneId, x, y } = from.route.place;
    updateSettings({ zoneId, position: { x, y } });
    change({ from: MY_LOCATION }, { replace: true });
  }

  const clearFit = useCallback(() => setFit(null), []);
  const cancelPick = useCallback(() => setPicking(null), []);
  const myZone = model?.zone;
  const myPlace = model?.playerEnd.place;
  const myLocationLabel = myZone && myPlace ? pointTitle(myZone, myPlace.x, myPlace.y, places) : null;

  return {
    to,
    toKey: trip.to ? formatEndpoint(trip.to) : "",
    from,
    fromKey: `${trip.from === MY_LOCATION ? MY_LOCATION : formatEndpoint(trip.from)}|${from?.title ?? ""}`,
    fromIsMe: trip.from === MY_LOCATION,
    linkMissing: Boolean(data && trip.to && !to),
    directionsOpen: isOpen && to !== null,
    directions,
    isPlanning,
    walkStatus: walk.status,
    retryWalk: walk.retry,
    highlightStep: setHighlight,
    myLocationLabel,
    route,
    fit,
    clearFit,
    picking,
    setTo,
    setFrom,
    openDirections,
    directionsTo,
    closeDirections,
    clear,
    swap,
    chooseOnMap: setPicking,
    pickPoint,
    cancelPick,
    setAsMyLocation,
  };
}
