import { DIRECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/directionsCopy";
import { WALK_STATUS } from "@mygamingassistant/api-client/wow/hooks/useWalkGraphs";
import type { LoadStatus } from "@mygamingassistant/api-client/wow/types/loadStatus";
import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import type { WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import { ENDPOINT_SUBMIT, submitEndpointText } from "@mygamingassistant/api-client/wow/worldMap/endpointSubmit";
import { searchMap, type SearchContext } from "@mygamingassistant/api-client/wow/worldMap/search";
import { ENDPOINT_KIND, MY_LOCATION, type Endpoint } from "@mygamingassistant/api-client/wow/worldMap/trip";
import { FACTION_NAME } from "@mygamingassistant/api-client/wow/data/factionNames";
import type { Directions } from "@mygamingassistant/api-client/wow/worldMap/directions";
import type { Place } from "@mygamingassistant/api-client/wow/worldMap/places";
import { LoadingButton, useLargeText, useTheme } from "@platform/mobile";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Keyboard, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DIRECTIONS_FIELDS_MAX_SHARE, DIRECTIONS_MESSAGES, DIRECTIONS_TEST_IDS } from "../../../../constants/wowDirections";
import { MAP_ANNOUNCE_DELAY_MS } from "../../../../constants/wowMap";
import { useMapSearchResults } from "../../../../hooks/useMapSearchResults";
import type { EndpointDraftState } from "../../../../types/EndpointDraftState";
import type { EndpointField } from "../../../../types/EndpointField";
import type { WorldMapScreenState } from "../../../../types/WorldMapScreenState";
import { focusForScreenReader } from "../../../../utils/screenReaderFocus";
import { useSettledAnnouncement } from "../../shared/useSettledAnnouncement";
import MapSearchResultsList from "../MapSearchResultsList";
import DirectionsEndpoints from "./DirectionsEndpoints";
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
export default function DirectionsView({ data, screen, endpoint, context, creaturesStatus, onSearchWanted, onRetryNpcs, onClose }: DirectionsViewProps) {
  const { spacing, fontSize, colors } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const isLargeText = useLargeText();
  const { planner, travel, settings, places } = screen;
  const { from, to, directions } = planner;
  const [error, setError] = useState<string | null>(null);
  const say = useSettledAnnouncement(MAP_ANNOUNCE_DELAY_MS);
  const { results, isBehind } = useMapSearchResults(endpoint.draft?.text ?? "", endpoint.isEdited, data, places, context);
  const field = endpoint.draft?.field ?? null;
  const isPickerShown = endpoint.isEdited || (field === "from" && planner.myLocationLabel !== null);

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

  // A screen reader is taken to the heading on opening, as the controls that were pressed are gone.
  const headingRef = useRef<ComponentRef<typeof Text>>(null);
  useEffect(() => {
    const timer = setTimeout(() => focusForScreenReader(headingRef.current), 0);
    return () => clearTimeout(timer);
  }, []);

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

  function shortcut() {
    choose("from", MY_LOCATION);
  }

  function setAsMyLocation() {
    if (from) say(DIRECTIONS_MESSAGES.locationSet(from.title));
    planner.setAsMyLocation();
  }

  const shortcuts = field === "from" && planner.myLocationLabel ? [{ id: MY_LOCATION, primary: DIRECTIONS_COPY.yourLocation, secondary: planner.myLocationLabel }] : [];

  // The fields stay where they are in the tree whether or not matches are listed under them, so the box being typed in keeps
  // its focus. They scroll if they take more than their share of a small screen at the largest text sizes.
  return (
    <View style={{ flex: 1 }} testID={DIRECTIONS_TEST_IDS.view}>
      <ScrollView
        contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm }}
        keyboardShouldPersistTaps="handled"
        style={{ flexGrow: 0, flexShrink: 0, maxHeight: windowHeight * DIRECTIONS_FIELDS_MAX_SHARE }}
      >
        <View style={{ flexDirection: isLargeText ? "column" : "row", alignItems: isLargeText ? "flex-start" : "center", justifyContent: "space-between", gap: spacing.sm }}>
          <Text accessibilityRole="header" ref={headingRef} style={{ flex: isLargeText ? undefined : 1, fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
            {DIRECTIONS_COPY.heading}
          </Text>
          <LoadingButton accessibilityLabel={DIRECTIONS_COPY.closeLabel} onPress={onClose} variant="ghost">
            {DIRECTIONS_COPY.close}
          </LoadingButton>
        </View>
        <DirectionsEndpoints endpoint={endpoint} error={error} from={from} fromIsMe={planner.fromIsMe} onSetAsMyLocation={setAsMyLocation} onSubmit={submit} onSwap={planner.swap} onType={type} to={to} />
      </ScrollView>
      {isPickerShown ? (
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
          <DirectionsSteps directions={directions} faction={settings.faction} from={from} isPlanning={planner.isPlanning} onRetryWalk={planner.retryWalk} to={to} walkStatus={planner.walkStatus} />
        </ScrollView>
      )}
    </View>
  );
}
