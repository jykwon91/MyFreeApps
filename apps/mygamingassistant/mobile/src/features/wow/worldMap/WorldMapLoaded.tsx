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
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { MAP_ANNOUNCE_DELAY_MS, MAP_MESSAGES, MAP_TAB_SEGMENTS, MAP_TEST_IDS, MAP_VIEW } from "../../../constants/wowMap";
import { useWorldMapScreen } from "../../../hooks/useWorldMapScreen";
import type { MapPress } from "../../../types/MapPress";
import type { MapListNote } from "../../../types/MapListNote";
import { useSettledAnnouncement } from "../shared/useSettledAnnouncement";
import MapLinkBanner from "./MapLinkBanner";
import MapListView from "./MapListView";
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
  const say = useSettledAnnouncement(MAP_ANNOUNCE_DELAY_MS);
  const isTyping = query.trim().length > 0;
  const context = useMemo(() => ({ faction: settings.faction, player: model?.player ?? null }), [settings.faction, model?.player]);
  const results = useMemo(() => (isTyping ? searchMap(query, data, screen.places, context) : null), [isTyping, query, data, screen.places, context]);

  // Back steps back only from what covers the screen (the picked place's card, the search); otherwise it leaves, and
  // the iOS edge swipe works.
  const isCardShown = screen.tab === MAP_VIEW.map && screen.selectedPoiId !== null && !isTyping;
  usePreventRemove(isCardShown || isTyping || mapSearch.search !== null, () => {
    if (isTyping) setQuery("");
    else if (isCardShown) screen.clearSelection();
    else mapSearch.clear();
  });

  const resultCount = results ? results.npcs.length + results.places.length : null;
  useEffect(() => {
    if (resultCount !== null) say(MAP_MESSAGES.searchCount(resultCount));
  }, [resultCount, query, say]);

  function type(text: string) {
    setQuery(text);
    if (text.trim()) onSearchWanted();
  }

  function pickNpc(poiId: string) {
    setQuery("");
    screen.select(poiId);
  }

  function pickPlace(place: Place) {
    setQuery("");
    const end = resolveEndpoint({ kind: ENDPOINT_KIND.place, placeId: place.id }, data, screen.places, settings.faction);
    const fit = end ? endpointFit(data, end) : null;
    if (fit) screen.fitTo(fit);
  }

  function showAll() {
    if (!results) return;
    const searched = results.didYouMean ?? query.trim();
    setQuery("");
    mapSearch.show({ query: searched, hits: results.allNpcs });
  }

  const notes: MapListNote[] = [];
  if (capturesFailed) notes.push({ key: "captures", text: WORLD_MAP_COPY.capturesFailed, tone: "warning" });
  if (model?.zone.foreverOnly) notes.push({ key: "forever", text: WORLD_MAP_COPY.foreverOnly(model.zone.name), tone: "warning" });

  return (
    <View style={{ flex: 1 }}>
      <View style={{ gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.sm }}>
        <WhereSummaryRow data={data} onPress={() => setWhereOpen(true)} settings={settings} />
        <View testID={MAP_TEST_IDS.search}>
          <SearchField accessibilityLabel={MAP_MESSAGES.searchLabel} onChangeText={type} onClear={() => setQuery("")} placeholder={MAP_MESSAGES.searchPlaceholder} value={query} />
        </View>
        {screen.linkNote ? <MapLinkBanner note={screen.linkNote} onRetry={screen.retryLink} /> : null}
        {isTyping ? null : <SegmentedControl accessibilityLabel={MAP_MESSAGES.tabsLabel} onChange={screen.setTab} segments={MAP_TAB_SEGMENTS} value={screen.tab} />}
      </View>
      {results ? (
        <MapSearchResultsList
          isLoadingNpcs={creaturesStatus === LOAD_STATUS.loading}
          npcsFailed={creaturesStatus === LOAD_STATUS.error}
          onRetryNpcs={onRetryNpcs}
          onPickNpc={pickNpc}
          onPickPlace={pickPlace}
          onShowAll={showAll}
          onTakeSpelling={setQuery}
          results={results}
          showAllCount={results.allNpcs.length > 1 ? defaultResultCount(results.allNpcs, settings.faction) : null}
        />
      ) : null}
      {!results && screen.tab === MAP_VIEW.map ? (
        <MapTabView data={data} isLayersOpen={isLayersOpen} press={press} screen={screen} setLayersOpen={setLayersOpen} setPress={setPress} />
      ) : null}
      {!results && screen.tab === MAP_VIEW.list ? <MapListView data={data} notes={notes} onSetWhere={() => setWhereOpen(true)} screen={screen} /> : null}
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
