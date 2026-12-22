import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import { WORLD_MAP_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/worldMapCopy";
import { ENDPOINT_KIND, endpointFit, resolveEndpoint } from "@mygamingassistant/api-client/wow/worldMap/trip";
import type { LoadStatus } from "@mygamingassistant/api-client/wow/types/loadStatus";
import type { WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import { defaultResultCount } from "@mygamingassistant/api-client/wow/worldMap/mapSearch";
import type { Place } from "@mygamingassistant/api-client/wow/worldMap/places";
import { searchMap } from "@mygamingassistant/api-client/wow/worldMap/search";
import { SearchField, SegmentedControl, useTheme } from "@platform/mobile";
import { usePreventRemove } from "expo-router";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Keyboard, ScrollView, View } from "react-native";
import { BACK_ACTION_TYPES } from "../../../constants/navigation";
import { MAP_ANNOUNCE_DELAY_MS, MAP_MESSAGES, MAP_TAB_SEGMENTS, MAP_TEST_IDS, MAP_VIEW } from "../../../constants/wowMap";
import { useWorldMapScreen } from "../../../hooks/useWorldMapScreen";
import type { MapPress } from "../../../types/MapPress";
import type { MapListNote } from "../../../types/MapListNote";
import { useSettledAnnouncement } from "../shared/useSettledAnnouncement";
import MapLinkBanner from "./MapLinkBanner";
import MapListView from "./MapListView";
import MapSearchBusy from "./MapSearchBusy";
import MapSearchResultsList from "./MapSearchResultsList";
import MapTabView from "./MapTabView";
import WhereSheet from "./WhereSheet";
import WhereSummaryRow from "./WhereSummaryRow";

interface WorldMapLoadedProps {
  data: WorldMapData;
  capturesFailed: boolean;
  creaturesStatus: LoadStatus | null;
  /** The search was first used, or a link names an NPC the services lack: load the NPC index. */
  onSearchWanted: () => void;
  /** Loads the NPC index again after it failed. */
  onRetryNpcs: () => void;
}

/**
 * The World Map once its data is in: who and where you are, Find, then the Map or the List. What's typed in Find
 * replaces the tabs until a result is picked or the field cleared. Back lets go of the picked place, then the
 * search, before it leaves (the sheets close themselves first).
 */
export default function WorldMapLoaded({ data, capturesFailed, creaturesStatus, onSearchWanted, onRetryNpcs }: WorldMapLoadedProps) {
  const { spacing } = useTheme();
  const creatures = useMemo(() => ({ status: creaturesStatus, request: onSearchWanted, retry: onRetryNpcs }), [creaturesStatus, onSearchWanted, onRetryNpcs]);
  const screen = useWorldMapScreen(data, creatures);
  const { settings, model, mapSearch } = screen;
  const [isWhereOpen, setWhereOpen] = useState(false);
  const [isLayersOpen, setLayersOpen] = useState(false);
  const [press, setPress] = useState<MapPress | null>(null);
  const [query, setQuery] = useState("");
  // What's typed lists its matches in place of the tabs until one is picked, "Show all" is pressed or it's cleared.
  const [isResultsOpen, setResultsOpen] = useState(false);
  const say = useSettledAnnouncement(MAP_ANNOUNCE_DELAY_MS);
  const isTyping = isResultsOpen && query.trim().length > 0;
  // Once the matches are shown on the map, the field keeps saying what they are (as the website's does).
  const fieldText = isResultsOpen ? query : (mapSearch.search?.query ?? "");
  const context = useMemo(() => ({ faction: settings.faction, player: model?.player ?? null }), [settings.faction, model?.player]);
  // The search runs behind the typing (a keystroke never waits for it); until it catches up it says it's searching.
  const searchedQuery = useDeferredValue(query);
  const isSearchBehind = searchedQuery !== query;
  const results = useMemo(
    () => (isTyping && searchedQuery.trim() ? searchMap(searchedQuery, data, screen.places, context) : null),
    [isTyping, searchedQuery, data, screen.places, context],
  );

  // Back steps back only from what covers the screen (the picked place's card, the search); otherwise it leaves, and
  // the iOS edge swipe works. Any other way off the screen (a link elsewhere, dismissing the stack) goes at once.
  const isCardShown = screen.tab === MAP_VIEW.map && screen.selectedPoiId !== null && !isTyping;
  const [isLeaving, setLeaving] = useState(false);
  usePreventRemove(!isLeaving && (isCardShown || isTyping || mapSearch.search !== null), ({ data: { action }, repeat }) => {
    if (!BACK_ACTION_TYPES.has(action.type)) {
      setLeaving(true);
      repeat();
    } else if (isTyping) closeResults();
    else if (isCardShown) screen.clearSelection();
    else mapSearch.clear();
  });

  const resultCount = results ? results.npcs.length + results.places.length : null;
  useEffect(() => {
    if (resultCount !== null) say(MAP_MESSAGES.searchCount(resultCount));
  }, [resultCount, searchedQuery, say]);

  function type(text: string) {
    setQuery(text);
    setResultsOpen(true);
    if (text.trim()) onSearchWanted();
  }

  /** Puts the keyboard away (the field lets go of focus) and the matches list with it. */
  function closeResults() {
    Keyboard.dismiss();
    setResultsOpen(false);
    setQuery("");
  }

  function clearField() {
    closeResults();
    mapSearch.clear();
  }

  function pickNpc(poiId: string) {
    closeResults();
    screen.select(poiId);
  }

  function pickPlace(place: Place) {
    closeResults();
    const end = resolveEndpoint({ kind: ENDPOINT_KIND.place, placeId: place.id }, data, screen.places, settings.faction);
    const fit = end ? endpointFit(data, end) : null;
    if (fit) screen.fitTo(fit);
  }

  function showAll() {
    if (!results) return;
    const searched = results.didYouMean ?? searchedQuery.trim();
    closeResults();
    mapSearch.show({ query: searched, hits: results.allNpcs });
  }

  const notes: MapListNote[] = [];
  if (capturesFailed) notes.push({ key: "captures", text: WORLD_MAP_COPY.capturesFailed, tone: "warning" });
  if (model?.zone.foreverOnly) notes.push({ key: "forever", text: WORLD_MAP_COPY.foreverOnly(model.zone.name), tone: "warning" });

  return (
    <View style={{ flex: 1 }}>
      {/* At large text sizes these give way, and scroll, before the map goes under its least height. */}
      <ScrollView
        contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.sm }}
        keyboardShouldPersistTaps="handled"
        style={{ flexGrow: 0, flexShrink: 1 }}
        testID={MAP_TEST_IDS.chrome}
      >
        <WhereSummaryRow data={data} onPress={() => setWhereOpen(true)} settings={settings} />
        <View testID={MAP_TEST_IDS.search}>
          <SearchField accessibilityLabel={MAP_MESSAGES.searchLabel} onChangeText={type} onClear={clearField} placeholder={MAP_MESSAGES.searchPlaceholder} value={fieldText} />
        </View>
        {screen.linkNote ? <MapLinkBanner note={screen.linkNote} onRetry={screen.retryLink} /> : null}
        {isTyping ? null : <SegmentedControl accessibilityLabel={MAP_MESSAGES.tabsLabel} onChange={screen.setTab} segments={MAP_TAB_SEGMENTS} value={screen.tab} />}
      </ScrollView>
      {isTyping && !results ? (
        <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm }}>
          <MapSearchBusy />
        </View>
      ) : null}
      {results ? (
        <MapSearchResultsList
          isUpdating={isSearchBehind}
          isLoadingNpcs={creaturesStatus === LOAD_STATUS.loading}
          npcsFailed={creaturesStatus === LOAD_STATUS.error}
          onRetryNpcs={onRetryNpcs}
          onPickNpc={pickNpc}
          onPickPlace={pickPlace}
          onShowAll={showAll}
          onTakeSpelling={type}
          results={results}
          showAllCount={results.allNpcs.length > 1 ? defaultResultCount(results.allNpcs, settings.faction) : null}
        />
      ) : null}
      {!isTyping && screen.tab === MAP_VIEW.map ? (
        <MapTabView data={data} isLayersOpen={isLayersOpen} press={press} screen={screen} setLayersOpen={setLayersOpen} setPress={setPress} />
      ) : null}
      {!isTyping && screen.tab === MAP_VIEW.list ? <MapListView data={data} notes={notes} onSetWhere={() => setWhereOpen(true)} screen={screen} /> : null}
      <WhereSheet
        changeSettings={screen.changeSettings}
        data={data}
        isOpen={isWhereOpen}
        onClose={() => setWhereOpen(false)}
        places={screen.places}
        settings={settings}
      />
    </View>
  );
}
