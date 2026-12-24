import { MAP_PAGE_SIZES } from "@mygamingassistant/api-client/wow/data/worldMap/mapListPageSizes";
import { WORLD_MAP_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/worldMapCopy";
import type { WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import { instanceLevelLine } from "@mygamingassistant/api-client/wow/worldMap/instanceLevelLine";
import { nextWarlockTraining } from "@mygamingassistant/api-client/wow/worldMap/training";
import { Banner, EmptyState, ListSeparator, LoadingButton, useTheme } from "@platform/mobile";
import { useRef, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { SectionList, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MAP_MESSAGES, MAP_SCROLL_RESTORE_TRIES, MAP_SCROLL_THROTTLE_MS, MAP_TEST_IDS, MAP_VIEW } from "../../../constants/wowMap";
import { LEVEL_BAND_TONE } from "../../../constants/wowMapLevelTones";
import { useWowToneColors } from "../../../hooks/useWowToneColors";
import type { MapListItem } from "../../../types/MapListItem";
import type { MapListNote } from "../../../types/MapListNote";
import type { ListScrollOffset } from "../../../types/ListScrollOffset";
import type { MapPagedSection } from "../../../types/MapPagedSection";
import type { WorldMapScreenState } from "../../../types/WorldMapScreenState";
import { mapListSections } from "../../../utils/mapListSections";
import ListEmptyWithClear from "../shared/ListEmptyWithClear";
import WowScreenFooter from "../shared/WowScreenFooter";
import MapFindFilters from "./MapFindFilters";
import MapPoiRow from "./MapPoiRow";
import MapQuestList from "./MapQuestList";
import MapSearchTools from "./MapSearchTools";

interface MapListViewProps {
  data: WorldMapData;
  screen: WorldMapScreenState;
  notes: readonly MapListNote[];
  onSetWhere: () => void;
  /** How much of each section is shown, kept by the screen so it comes back after the directions cover this tab. */
  limits: Record<MapPagedSection, number>;
  setLimits: Dispatch<SetStateAction<Record<MapPagedSection, number>>>;
  /** How far down the list was scrolled, kept for the same reason. */
  scrollOffset: ListScrollOffset;
}

/**
 * The List tab: everything the map shows, as a list a screen reader can walk. Each place has Show on map, which
 * opens the Map tab zoomed in on it with its card.
 */
export default function MapListView({ data, screen, notes, onSetWhere, limits, setLimits, scrollOffset }: MapListViewProps) {
  const { colors, spacing, fontSize } = useTheme();
  const tones = useWowToneColors();
  const { bottom } = useSafeAreaInsets();
  const { model, settings, mapSearch, selectedPoiId } = screen;
  const list = useRef<SectionList<MapListItem>>(null);
  // Back from the directions, or from the Map tab: down the list where it was...
  const restore = useRef({ done: false, tries: 0, viewport: 0 });
  // ...once the rows are laid out far enough that a scroll can reach it (the first layout may be only some of them), for a few layouts.
  const restoreScroll = (_width: number, contentHeight: number) => {
    const state = restore.current;
    if (state.done) return;
    const y = scrollOffset.read();
    state.tries += 1;
    if (y > 0 && contentHeight - state.viewport < y && state.tries < MAP_SCROLL_RESTORE_TRIES) return;
    state.done = true;
    if (y > 0) list.current?.getScrollResponder()?.scrollTo({ y, animated: false });
  };
  const search = mapSearch.search && mapSearch.view ? { query: mapSearch.search.query, view: mapSearch.view } : null;
  const sections = mapListSections({ model, level: settings.level, search, notes, training: nextWarlockTraining(settings.classId, settings.level), limits });

  function poiRow(item: Extract<MapListItem, { kind: "poi" | "instance" }>, extra?: ReactNode) {
    return (
      <MapPoiRow
        data={data}
        faction={settings.faction}
        heading={item.kind === "poi" ? item.heading : undefined}
        onDirections={screen.openDirections}
        onShowOnMap={screen.select}
        ranked={item.ranked}
        selected={item.ranked.poi.id === selectedPoiId}
      >
        {extra}
      </MapPoiRow>
    );
  }

  function renderItem({ item }: { item: MapListItem }) {
    switch (item.kind) {
      case "note":
        return <Banner message={item.text} tone={item.tone} />;
      case "centre":
        return <Banner actions={[{ label: MAP_MESSAGES.setWhere, onPress: onSetWhere }]} message={`${MAP_MESSAGES.zoneCentre(item.zone)} ${MAP_MESSAGES.straightLine}`} tone="info" />;
      case "noZone":
        return <EmptyState action={{ label: MAP_MESSAGES.setWhere, onPress: onSetWhere }} body={MAP_MESSAGES.noZone} heading={MAP_MESSAGES.whereSheetTitle} />;
      case "poi":
        return poiRow(item);
      case "instance": {
        const line = instanceLevelLine(item.ranked.poi, settings.level);
        return poiRow(
          item,
          <Text style={{ fontSize: fontSize.sm, color: line.band ? tones[LEVEL_BAND_TONE[line.band]] : colors.mutedForeground }}>{line.text}</Text>,
        );
      }
      case "questGiver":
        return (
          <MapPoiRow
            data={data}
            faction={settings.faction}
            onDirections={screen.openDirections}
            onShowOnMap={screen.select}
            ranked={item.giver.ranked}
            selected={item.giver.ranked.poi.id === selectedPoiId}
          >
            <MapQuestList giverName={item.giver.ranked.poi.name} level={settings.level} quests={item.giver.quests} />
          </MapPoiRow>
        );
      case "none":
      case "questLevel":
        return <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{item.text}</Text>;
      case "findFilters":
        return <MapFindFilters classId={settings.classId} find={screen.find} onChanged={() => setLimits((all) => ({ ...all, find: MAP_PAGE_SIZES.find }))} />;
      case "findEmpty":
        return <ListEmptyWithClear clearLabel={screen.find.atDefaults ? null : WORLD_MAP_COPY.resetFilters} message={WORLD_MAP_COPY.findNone} onClear={screen.find.reset} />;
      case "searchTools":
        return search ? (
          <MapSearchTools
            mapSearch={mapSearch}
            onFitAll={() => {
              screen.setTab(MAP_VIEW.map);
              mapSearch.fitAll();
            }}
            view={search.view}
          />
        ) : null;
      case "more":
        return (
          <LoadingButton onPress={() => setLimits((all) => ({ ...all, [item.section]: all[item.section] + MAP_PAGE_SIZES[item.section] }))} variant="secondary">
            {MAP_MESSAGES.showMoreLeft(item.left)}
          </LoadingButton>
        );
    }
  }

  return (
    <SectionList
      contentContainerStyle={{ padding: spacing.lg, paddingBottom: bottom + spacing.xl }}
      // All of it at once: "Show more" keeps each section to a page, and a screen reader can then reach every row.
      initialNumToRender={sections.reduce((total, section) => total + section.data.length + 1, 0)}
      ItemSeparatorComponent={ListSeparator}
      keyboardShouldPersistTaps="handled"
      keyExtractor={(item) => item.key}
      onContentSizeChange={restoreScroll}
      // A list the player has taken hold of is theirs: the place it was kept at no longer applies.
      onScrollBeginDrag={() => {
        restore.current.done = true;
      }}
      onLayout={(event) => {
        restore.current.viewport = event.nativeEvent.layout.height;
      }}
      onScroll={(event) => {
        scrollOffset.write(event.nativeEvent.contentOffset.y);
      }}
      ref={list}
      scrollEventThrottle={MAP_SCROLL_THROTTLE_MS}
      ListFooterComponent={
        <View style={{ paddingTop: spacing.xl }}>
          <WowScreenFooter />
        </View>
      }
      renderItem={renderItem}
      renderSectionHeader={({ section }) =>
        section.title ? (
          <Text accessibilityRole="header" style={{ paddingTop: spacing.lg, paddingBottom: spacing.sm, fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground, backgroundColor: colors.background }}>
            {section.title}
          </Text>
        ) : null
      }
      sections={sections}
      stickySectionHeadersEnabled={false}
      testID={MAP_TEST_IDS.list}
    />
  );
}
