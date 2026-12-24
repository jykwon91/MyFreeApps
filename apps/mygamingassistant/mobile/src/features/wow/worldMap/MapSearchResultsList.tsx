import type { MapSearchResults } from "@mygamingassistant/api-client/wow/worldMap/search";
import { placeLabel, type Place } from "@mygamingassistant/api-client/wow/worldMap/places";
import { Banner, KeyboardAwareScroll, LoadingButton, MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MAP_MESSAGES, MAP_ROW_ICON_SIZE, MAP_TEST_IDS } from "../../../constants/wowMap";
import { PRESSED_OPACITY } from "../../../constants/wowFade";
import { mapPoiGlyph } from "../../../utils/mapPoiGlyph";
import GameIcon from "../shared/GameIcon";
import MapSearchBusy from "./MapSearchBusy";

/** A pick above the matches ("Your location"). */
interface MapSearchShortcut {
  id: string;
  primary: string;
  secondary: string;
}

interface MapSearchResultsListProps {
  /** The matches; null while there is nothing to match (only the shortcuts show). */
  results: MapSearchResults | null;
  shortcuts?: readonly MapSearchShortcut[];
  onShortcut?: (id: string) => void;
  /** What's typed has moved on: these are the matches for an earlier text, until the search catches up. */
  isUpdating: boolean;
  /** How many "Show all" would list; null when there's only one match. */
  showAllCount: number | null;
  isLoadingNpcs: boolean;
  /** The NPC index didn't load: only places and the built-in NPCs match. */
  npcsFailed: boolean;
  onRetryNpcs: () => void;
  onTakeSpelling: (name: string) => void;
  onShowAll?: () => void;
  onPickNpc: (poiId: string) => void;
  onPickPlace: (place: Place) => void;
}

/** What's typed in Find (or in the directions' From and To) matches, in place of what's under it until it's picked from or cleared. */
export default function MapSearchResultsList(props: MapSearchResultsListProps) {
  const { results, showAllCount, shortcuts = [] } = props;
  const { colors, spacing, fontSize, radius } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const rowStyle = ({ pressed }: { pressed: boolean }) => ({
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: spacing.sm,
    minHeight: MIN_TOUCH_TARGET,
    padding: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    opacity: pressed ? PRESSED_OPACITY : 1,
  });
  const nothing = results !== null && !results.npcs.length && !results.places.length;
  return (
    <KeyboardAwareScroll
      accessibilityState={{ busy: props.isUpdating }}
      contentContainerStyle={{ gap: spacing.sm, padding: spacing.lg, paddingBottom: bottom + spacing.xl }}
      padForNavigationBar={false}
      testID={MAP_TEST_IDS.searchResults}
    >
      {props.isUpdating ? <MapSearchBusy /> : null}
      {shortcuts.map((shortcut) => (
        <Pressable key={shortcut.id} accessibilityLabel={`${shortcut.primary}, ${shortcut.secondary}`} accessibilityRole="button" onPress={() => props.onShortcut?.(shortcut.id)} style={rowStyle}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{shortcut.primary}</Text>
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{shortcut.secondary}</Text>
          </View>
        </Pressable>
      ))}
      {results?.didYouMean ? (
        <LoadingButton onPress={() => props.onTakeSpelling(results.didYouMean ?? "")} variant="ghost">
          {MAP_MESSAGES.whereDidYouMean(results.didYouMean)}
        </LoadingButton>
      ) : null}
      {showAllCount !== null ? <LoadingButton onPress={() => props.onShowAll?.()}>{MAP_MESSAGES.searchShowAll(showAllCount)}</LoadingButton> : null}
      {results?.npcs.length ? (
        <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
          {MAP_MESSAGES.searchNpcs}
        </Text>
      ) : null}
      {results?.npcs.map(({ poi, zone, boss }) => (
        <Pressable key={poi.id} accessibilityRole="button" onPress={() => props.onPickNpc(poi.id)} style={rowStyle}>
          <GameIcon glyph={mapPoiGlyph(poi)} icon={null} size={MAP_ROW_ICON_SIZE} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{poi.name}</Text>
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{[boss, poi.title, zone.name].filter(Boolean).join(" · ")}</Text>
          </View>
        </Pressable>
      ))}
      {results?.places.length ? (
        <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
          {MAP_MESSAGES.searchPlaces}
        </Text>
      ) : null}
      {results?.places.map((place) => (
        <Pressable key={place.id} accessibilityRole="button" onPress={() => props.onPickPlace(place)} style={rowStyle}>
          <Text style={{ flex: 1, fontSize: fontSize.md, color: colors.foreground }}>{placeLabel(place)}</Text>
        </Pressable>
      ))}
      {props.isLoadingNpcs ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{MAP_MESSAGES.searchLoading}</Text> : null}
      {props.npcsFailed ? <Banner actions={[{ label: MAP_MESSAGES.retry, onPress: props.onRetryNpcs }]} message={MAP_MESSAGES.searchNpcsFailed} /> : null}
      {nothing && !props.isLoadingNpcs ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{MAP_MESSAGES.searchNothing}</Text> : null}
    </KeyboardAwareScroll>
  );
}
