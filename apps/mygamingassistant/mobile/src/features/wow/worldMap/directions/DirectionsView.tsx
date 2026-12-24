import { DIRECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/directionsCopy";
import { WALK_STATUS } from "@mygamingassistant/api-client/wow/hooks/useWalkGraphs";
import type { LoadStatus } from "@mygamingassistant/api-client/wow/types/loadStatus";
import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import type { WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import { ENDPOINT_SUBMIT, submitEndpointText } from "@mygamingassistant/api-client/wow/worldMap/endpointSubmit";
import { CHOOSE_ON_MAP_SHORTCUT, endpointShortcuts } from "@mygamingassistant/api-client/wow/worldMap/endpointShortcuts";
import { searchMap, type SearchContext } from "@mygamingassistant/api-client/wow/worldMap/search";
import { ENDPOINT_KIND, MY_LOCATION, PICK_TARGET, resolveEndpoint, type Endpoint } from "@mygamingassistant/api-client/wow/worldMap/trip";
import { FACTION_NAME } from "@mygamingassistant/api-client/wow/data/factionNames";
import type { Directions } from "@mygamingassistant/api-client/wow/worldMap/directions";
import type { Place } from "@mygamingassistant/api-client/wow/worldMap/places";
import { LoadingButton, MIN_TOUCH_TARGET, SegmentedControl, useLargeText, useScreenReaderEnabled, useTheme } from "@platform/mobile";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { FULL_VIEW } from "@mygamingassistant/api-client/wow/worldMap/mapViewport";
import { Keyboard, Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DIRECTIONS_FIELDS_MAX_SHARE, DIRECTIONS_MAP_HEADER_MAX_SHARE, DIRECTIONS_MESSAGES, DIRECTIONS_PICK_SAID, DIRECTIONS_TAB_SEGMENTS, DIRECTIONS_TAP_PROMPTS, DIRECTIONS_TEST_IDS, DIRECTIONS_VIEW } from "../../../../constants/wowDirections";
import { MAP_ANNOUNCE_DELAY_MS } from "../../../../constants/wowMap";
import { useMapSearchResults } from "../../../../hooks/useMapSearchResults";
import { useDirectionsMapFit } from "../../../../hooks/useDirectionsMapFit";
import type { DirectionsLookState } from "../../../../types/DirectionsLookState";
import type { MapViewed } from "../../../../types/MapViewed";
import type { EndpointDraftState } from "../../../../types/EndpointDraftState";
import type { EndpointField } from "../../../../types/EndpointField";
import type { WorldMapScreenState } from "../../../../types/WorldMapScreenState";
import { focusForScreenReader } from "../../../../utils/screenReaderFocus";
import { useSettledAnnouncement } from "../../shared/useSettledAnnouncement";
import MapSearchResultsList from "../MapSearchResultsList";
import DirectionsEndpoints from "./DirectionsEndpoints";
import DirectionsMapView from "./DirectionsMapView";
import DirectionsSteps from "./DirectionsSteps";
import FlightPathChoice from "./FlightPathChoice";

interface DirectionsViewProps {
  data: WorldMapData;
  screen: WorldMapScreenState;
  endpoint: EndpointDraftState;
  context: SearchContext;
  /** The NPC index's load, which the matches wait on. */
  creaturesStatus: LoadStatus | null;
  /** What's typed in a box needs the NPC index: load it. */
  onSearchWanted: () => void;
  onRetryNpcs: () => void;
  onClose: () => void;
  /** Which view is open and which step is picked. */
  look: DirectionsLookState;
}

/** What a screen reader hears when the route settles: that it is ready (or isn't), and which way it goes. */
function routeMessage(directions: Directions | null, from: string, to: string, faction: string): string {
  const route = directions ? DIRECTIONS_COPY.routeReady(directions.steps.length) : DIRECTIONS_COPY.noRoute(from, to, faction);
  return directions ? `${route}. ${DIRECTIONS_MESSAGES.routeEnds(from, to)}.` : route;
}

/**
 * The website's Directions on a phone, in place of the Map and List tabs: From and To, the flight paths the route may use, and
 * the numbered steps. Typing in a box lists its matches under it. The trip is in the address, so Back, a link and the app
 * reopening all find the same route.
 */
export default function DirectionsView({ data, screen, endpoint, context, creaturesStatus, onSearchWanted, onRetryNpcs, onClose, look }: DirectionsViewProps) {
  const { spacing, fontSize, colors } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const isLargeText = useLargeText();
  const { planner, travel, settings, places } = screen;
  const { from, to, directions } = planner;
  const [error, setError] = useState<string | null>(null);
  const say = useSettledAnnouncement(MAP_ANNOUNCE_DELAY_MS);
  // A chosen spot is said by its own announcer, so the route that settles right after it never replaces it.
  const sayPick = useSettledAnnouncement(MAP_ANNOUNCE_DELAY_MS);
  // A screen reader reads the map as one element, so a tap can't choose a spot on it: "Choose on map" is offered only once it is known to be off.
  const canChooseOnMap = useScreenReaderEnabled() === false;
  const { results, isBehind } = useMapSearchResults(endpoint.draft?.text ?? "", endpoint.isEdited, data, places, context);
  const field = endpoint.draft?.field ?? null;
  // The map's zoom and position, kept here so they come back when the steps are shown and the map again.
  const [viewed, setViewed] = useState<MapViewed>({ mapId: screen.map.id, view: FULL_VIEW });
  const total = directions?.steps.length ?? 0;
  const isMap = look.view === DIRECTIONS_VIEW.map;
  const shortcuts = field === null ? [] : endpointShortcuts(field === "from" ? PICK_TARGET.start : PICK_TARGET.destination, planner.myLocationLabel, DIRECTIONS_TAP_PROMPTS).filter((each) => canChooseOnMap || each.id !== CHOOSE_ON_MAP_SHORTCUT);
  const isPickerShown = endpoint.isEdited || shortcuts.length > 0;
  const isPicking = planner.picking !== null;

  // The route is said when it changes after the view opened, never for the one it opened on: the heading takes focus then, and the
  // first route to settle (at once, or once the walk files are in) is only noted, so opening reads the same whichever it was.
  // By what it says, not by the object: a change of how the start is written (your own spot, set as your location) is not a new route.
  const routeKey = directions ? directions.steps.map((step) => step.text).join("\n") : null;
  const lastSaid = useRef<string | null | undefined>(undefined);
  const openedWithoutStart = useRef(false);
  useEffect(() => {
    if (planner.walkStatus === WALK_STATUS.loading || planner.isPlanning) return;
    // No start yet: the first route to appear is a change after opening, and is said (even if it is that none connects the ends).
    if (directions === undefined) {
      openedWithoutStart.current = true;
      lastSaid.current = undefined;
      return;
    }
    const previous = lastSaid.current;
    lastSaid.current = routeKey;
    if ((previous === undefined && !openedWithoutStart.current) || previous === routeKey || !from) return;
    say(routeMessage(directions, from.title, to?.title ?? "", FACTION_NAME[settings.faction]));
  }, [routeKey, directions, planner.walkStatus, planner.isPlanning, from, to, settings.faction, say]);

  // A step belongs to the route it was picked for. The address may hold one (from before, or a link's): the first route to settle, or a
  // route that has none, takes it as its own. A different route lets it go, in the very render the route changes, so a step for the
  // old route is never shown, highlighted or zoomed to on the new one. A step beyond the route's last (or not a number) is none.
  // `undefined` is no owner; `null` is the owner when the route has no key (none connects the ends), so the two never mix.
  const isSettled = directions !== undefined && !planner.isPlanning && planner.walkStatus !== WALK_STATUS.loading;
  const [stepOwner, setStepOwner] = useState<string | null | undefined>(undefined);
  if (isSettled && look.step === null && stepOwner !== undefined) setStepOwner(undefined);
  if (isSettled && look.step !== null && stepOwner === undefined) setStepOwner(routeKey);
  const step = isSettled && stepOwner === routeKey && look.step !== null && look.step <= total ? look.step : null;
  const { step: addressStep, setStep: setAddressStep } = look;
  useEffect(() => {
    if (isSettled && stepOwner !== undefined && stepOwner !== routeKey && addressStep !== null) setAddressStep(null);
  }, [isSettled, stepOwner, routeKey, addressStep, setAddressStep]);
  // Two quick presses of Next act on the step the first one chose, not the one the address still shows: the step the presses have
  // reached is kept until the address catches up with it (a render before that is behind, not a step back). An address that moves
  // to a step the presses never went through (a hand-edited one) is somewhere else: the presses are forgotten and it is followed.
  const latestStep = useRef(step);
  const pressedStep = useRef<number | null>(null);
  const passedAddresses = useRef<Set<number | null>>(new Set());
  // (A different route forgets the presses first, then the step is followed.)
  useEffect(() => {
    pressedStep.current = null;
  }, [routeKey]);
  useEffect(() => {
    if (pressedStep.current !== null && passedAddresses.current.has(addressStep) && step !== pressedStep.current) return;
    pressedStep.current = null;
    latestStep.current = step;
  }, [step, routeKey, addressStep]);
  useDirectionsMapFit(data, screen, look, step, routeKey);

  // A screen reader is taken to the heading on opening, as the controls that were pressed are gone.
  const headingRef = useRef<ComponentRef<typeof Text>>(null);
  useEffect(() => {
    const timer = setTimeout(() => focusForScreenReader(headingRef.current), 0);
    return () => clearTimeout(timer);
  }, []);

  // A screen reader follows what the press did: a step shown from the steps takes it to the step's line, the summary pressed takes it
  // back to the top of the steps (the controls pressed are gone from the screen either way).
  const stepLineRef = useRef<ComponentRef<typeof View>>(null);
  const focusAfter = useRef<"step" | "top" | null>(null);
  useEffect(() => {
    const target = focusAfter.current;
    if (!target || (target === "step") !== isMap) return;
    focusAfter.current = null;
    const timer = setTimeout(() => focusForScreenReader(target === "step" ? stepLineRef.current : headingRef.current), 0);
    return () => clearTimeout(timer);
  }, [isMap]);
  if (!to) return null;

  function choose(which: EndpointField, end: Endpoint | typeof MY_LOCATION) {
    setError(null);
    endpoint.clear();
    Keyboard.dismiss();
    if (which === "from") planner.setFrom(end);
    else planner.setTo(end);
  }

  function submit(which: EndpointField) {
    if (!endpoint.draft || !endpoint.isEdited) return;
    const text = endpoint.draft.text;
    const current = results && !isBehind ? results : searchMap(text, data, places, context);
    const outcome = submitEndpointText({ text, searched: current.didYouMean ?? text.trim(), data, places, currentZoneId: settings.zoneId, results: current, canShowAll: false });
    if (outcome.kind === ENDPOINT_SUBMIT.choose) choose(which, outcome.end);
    else if (outcome.kind === ENDPOINT_SUBMIT.error) setError(outcome.message);
  }

  function type(which: EndpointField, text: string) {
    setError(null);
    endpoint.type(which, text);
    if (text.trim()) onSearchWanted();
  }

  function pickPlace(place: Place) {
    if (field) choose(field, { kind: ENDPOINT_KIND.place, placeId: place.id });
  }

  function pickNpc(poiId: string) {
    if (field) choose(field, { kind: ENDPOINT_KIND.npc, poiId });
  }

  /** "Choose on map": the boxes are put away, the keyboard with them, and the map is shown to tap on. */
  function shortcut(id: string) {
    if (id === MY_LOCATION) {
      choose("from", MY_LOCATION);
      return;
    }
    if (id !== CHOOSE_ON_MAP_SHORTCUT || !field) return;
    setError(null);
    endpoint.clear();
    Keyboard.dismiss();
    planner.chooseOnMap(field === "from" ? PICK_TARGET.start : PICK_TARGET.destination);
    look.setView(DIRECTIONS_VIEW.map);
  }

  /** A tap on a zone's ground while choosing: it becomes the end being chosen, and that is said once. */
  function chooseSpot(x: number, y: number) {
    const target = planner.picking;
    if (!target) return;
    const spot = { kind: ENDPOINT_KIND.point, zoneId: screen.map.id, x, y } as const;
    const end = resolveEndpoint(spot, data, places, settings.faction);
    planner.pickPoint(spot.zoneId, x, y);
    if (end) sayPick(target === PICK_TARGET.start ? DIRECTIONS_PICK_SAID.start(end.title) : DIRECTIONS_PICK_SAID.destination(end.title));
  }

  function setAsMyLocation() {
    if (from) say(DIRECTIONS_MESSAGES.locationSet(from.title));
    planner.setAsMyLocation();
  }

  function walkTo(next: number) {
    if (pressedStep.current === null) passedAddresses.current = new Set([look.step]);
    passedAddresses.current.add(next);
    latestStep.current = next;
    pressedStep.current = next;
    setStepOwner(routeKey);
    look.setStep(next);
    const target = directions?.steps[next - 1];
    if (target) say(DIRECTIONS_MESSAGES.stepLabel(next, total, target.text));
  }
  const walkBy = (change: number) => walkTo(latestStep.current === null ? 1 : Math.min(total, Math.max(1, latestStep.current + change)));

  function showStepOnMap(next: number) {
    focusAfter.current = "step";
    setStepOwner(routeKey);
    look.showStep(next);
  }
  function showSteps() {
    planner.cancelPick();
    focusAfter.current = "top";
    look.setView(DIRECTIONS_VIEW.steps);
  }

  // The fields stay where they are in the tree whether or not matches are listed under them, so the box being typed in keeps
  // its focus. They scroll if they take more than their share of a small screen at the largest text sizes.
  return (
    <View style={{ flex: 1 }} testID={DIRECTIONS_TEST_IDS.view}>
      <ScrollView
        contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm }}
        keyboardShouldPersistTaps="handled"
        style={{ flexGrow: 0, flexShrink: 0, maxHeight: windowHeight * (isMap ? DIRECTIONS_MAP_HEADER_MAX_SHARE : DIRECTIONS_FIELDS_MAX_SHARE) }}
      >
        <View style={{ flexDirection: isLargeText ? "column" : "row", alignItems: isLargeText ? "flex-start" : "center", justifyContent: "space-between", gap: spacing.sm }}>
          <Text accessibilityRole="header" ref={headingRef} style={{ flex: isLargeText ? undefined : 1, fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
            {DIRECTIONS_COPY.heading}
          </Text>
          <LoadingButton accessibilityLabel={DIRECTIONS_COPY.closeLabel} onPress={onClose} variant="ghost">
            {DIRECTIONS_COPY.close}
          </LoadingButton>
        </View>
        {isMap ? (
          <Pressable
            accessibilityHint={DIRECTIONS_MESSAGES.summaryHint}
            accessibilityRole="button"
            onPress={showSteps}
            style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center" }}
            testID={DIRECTIONS_TEST_IDS.summary}
          >
            <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{from ? DIRECTIONS_MESSAGES.routeEnds(from.title, to.title) : to.title}</Text>
          </Pressable>
        ) : (
          <DirectionsEndpoints endpoint={endpoint} error={error} from={from} fromIsMe={planner.fromIsMe} onSetAsMyLocation={setAsMyLocation} onSubmit={submit} onSwap={planner.swap} onType={type} to={to} />
        )}
      </ScrollView>
      {isPickerShown || isPicking ? null : (
        <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }} testID={DIRECTIONS_TEST_IDS.tabs}>
          <SegmentedControl accessibilityLabel={DIRECTIONS_MESSAGES.tabsLabel} onChange={look.setView} segments={DIRECTIONS_TAB_SEGMENTS} value={look.view} />
        </View>
      )}
      {isMap ? (
        <DirectionsMapView data={data} onNext={() => walkBy(1)} onPrev={() => walkBy(-1)} onSpot={chooseSpot} screen={screen} setViewed={setViewed} step={step} stepLineRef={stepLineRef} to={to} viewed={viewed} />
      ) : isPickerShown ? (
        <MapSearchResultsList
          isLoadingNpcs={creaturesStatus === LOAD_STATUS.loading}
          isUpdating={isBehind}
          npcsFailed={creaturesStatus === LOAD_STATUS.error}
          onPickNpc={pickNpc}
          onPickPlace={pickPlace}
          onRetryNpcs={onRetryNpcs}
          onShortcut={shortcut}
          onTakeSpelling={(name) => type(field ?? "to", name)}
          results={endpoint.isEdited ? results : null}
          shortcuts={shortcuts}
          showAllCount={null}
        />
      ) : (
        <ScrollView contentContainerStyle={{ gap: spacing.lg, padding: spacing.lg, paddingBottom: bottom + spacing.xl }} keyboardShouldPersistTaps="handled" testID={DIRECTIONS_TEST_IDS.body}>
          <FlightPathChoice data={data} faction={settings.faction} travel={travel} />
          <DirectionsSteps directions={directions} faction={settings.faction} from={from} isPlanning={planner.isPlanning} onRetryWalk={planner.retryWalk} onShowStepOnMap={showStepOnMap} to={to} walkStatus={planner.walkStatus} />
        </ScrollView>
      )}
    </View>
  );
}
