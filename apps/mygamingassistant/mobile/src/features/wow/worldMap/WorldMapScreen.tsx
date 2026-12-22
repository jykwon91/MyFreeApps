import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import { WORLD_MAP_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/worldMapCopy";
import { useWorldMap } from "@mygamingassistant/api-client/wow/hooks/useWorldMap";
import { useWowSearchParams } from "@mygamingassistant/api-client/wow/hooks/useWowSearchParams";
import { SectionError, useTheme } from "@platform/mobile";
import { useCallback, useState } from "react";
import { View } from "react-native";
import { MAP_MESSAGES, MAP_TEST_IDS } from "../../../constants/wowMap";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import { mapOpenTab } from "../../../utils/mapOpenTab";
import WorldMapLoaded from "./WorldMapLoaded";
import WorldMapSkeleton from "./WorldMapSkeleton";

/**
 * The website's /wow-forever/map page, finding a place and seeing it on the map: where you are, a search for NPCs
 * and places, and the map and its list as two tabs. The website's directions, its marks and sharing a view aren't
 * on the phone yet. The NPC index (the biggest file) loads only once the search is first used.
 */
export default function WorldMapScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const { spacing } = useTheme();
  const [params] = useWowSearchParams();
  const [isSearchWanted, setSearchWanted] = useState(false);
  const state = useWorldMap(isSearchWanted);
  const wantSearch = useCallback(() => setSearchWanted(true), []);
  return (
    <View style={{ flex: 1 }} testID={MAP_TEST_IDS.screen}>
      {state.status === LOAD_STATUS.loading ? <WorldMapSkeleton tab={mapOpenTab(params)} /> : null}
      {state.status === LOAD_STATUS.error ? (
        <View style={{ padding: spacing.lg }}>
          <SectionError isRetrying={false} message={WORLD_MAP_COPY.loadError} onRetry={state.retry} retryLabel={MAP_MESSAGES.retry} retryingLabel={MAP_MESSAGES.retrying} />
        </View>
      ) : null}
      {state.status === LOAD_STATUS.ready && state.data ? (
        <WorldMapLoaded capturesFailed={state.capturesFailed} creaturesStatus={state.creaturesStatus} data={state.data} onRetryNpcs={state.retryCreatures} onSearchWanted={wantSearch} />
      ) : null}
    </View>
  );
}
