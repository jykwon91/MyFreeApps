import type { Game, Lineup } from "@mygamingassistant/api-client/types/game";
import { StaleDataBanner, useTheme } from "@platform/mobile";
import { useIsFocused } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import type { ReactElement } from "react";
import { FlatList, View } from "react-native";
import type { FlatListProps } from "react-native";
import { PANE_VISIBLE_PERCENT } from "../../constants/lineupDetail";
import type { LineupPaneKey, LineupPaneSpec } from "../../types/LineupPaneSpec";
import { lineupHeading } from "../../utils/lineupLabels";
import { lineupPanes } from "../../utils/lineupPanes";
import LineupNotes from "./LineupNotes";
import LineupPane from "./LineupPane";
import LineupSummary from "./LineupSummary";

const VIEWABILITY_CONFIG = { itemVisiblePercentThreshold: PANE_VISIBLE_PERCENT };

interface LineupDetailBodyProps {
  lineup: Lineup;
  game: Game | undefined;
  mapName: string | undefined;
  onOpenMap: (() => void) | undefined;
  /** Whether the lineup on show is older than the last attempt to refresh it, which failed. */
  isStale: boolean;
  refreshControl: ReactElement;
}

/** A loaded lineup: what it is and where, its four beats one under the other, then its notes. A clip plays only while its pane is on screen. */
export default function LineupDetailBody({ lineup, game, mapName, onOpenMap, isStale, refreshControl }: LineupDetailBodyProps) {
  const { colors, spacing } = useTheme();
  const isFocused = useIsFocused();
  const [visibleKeys, setVisibleKeys] = useState<ReadonlySet<LineupPaneKey>>(new Set());
  // FlatList wants one handler for its whole life.
  const onViewableItemsChanged = useCallback<NonNullable<FlatListProps<LineupPaneSpec>["onViewableItemsChanged"]>>(({ viewableItems }) => {
    setVisibleKeys(new Set(viewableItems.flatMap((token) => (token.item ? [token.item.key] : []))));
  }, []);
  const panes = useMemo(() => lineupPanes(lineup), [lineup]);
  const notes = lineup.notes?.trim() || null;
  return (
    <FlatList
      ListFooterComponent={notes ? <LineupNotes notes={notes} /> : undefined}
      ListHeaderComponent={
        <View style={{ gap: spacing.md, paddingBottom: spacing.md }}>
          <StaleDataBanner isShown={isStale} />
          <LineupSummary game={game} lineup={lineup} mapName={mapName} onOpenMap={onOpenMap} />
        </View>
      }
      contentContainerStyle={{ padding: spacing.lg }}
      data={panes}
      keyExtractor={(pane) => pane.key}
      onViewableItemsChanged={onViewableItemsChanged}
      refreshControl={refreshControl}
      // Android detaches off-screen rows, so a clip scrolled into view had no surface to draw on and stayed black. Four rows gain nothing from it.
      removeClippedSubviews={false}
      renderItem={({ item }) => (
        <View style={{ marginBottom: spacing.md }}>
          <LineupPane isVisible={isFocused && visibleKeys.has(item.key)} pane={item} title={lineup.title || lineupHeading(lineup)} />
        </View>
      )}
      style={{ backgroundColor: colors.background }}
      testID="lineup-detail"
      viewabilityConfig={VIEWABILITY_CONFIG}
    />
  );
}
