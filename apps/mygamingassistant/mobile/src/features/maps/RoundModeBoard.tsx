import type { Game, Lineup } from "@mygamingassistant/api-client/types/game";
import { EmptyState, ListSeparator, SectionError, useTheme } from "@platform/mobile";
import { FlatList, Text, View } from "react-native";
import { ROUND_MODE_MESSAGES } from "../../constants/boardPins";
import { MAP_BOARD_MESSAGES } from "../../constants/gameBoard";
import RoundModeCard from "./RoundModeCard";
import RoundModeButton from "./RoundModeButton";
import RoundModeSkeleton from "./RoundModeSkeleton";

interface RoundModeBoardProps {
  game: Game | undefined;
  /** "Game · Map · Side", the strip above the cards. */
  status: string;
  /** The pinned lineups, or undefined while they load. */
  lineups: readonly Lineup[] | undefined;
  hasFailed: boolean;
  onRetry: () => void;
  onExit: () => void;
  onOpenLineup: (lineupId: string) => void;
  onUnpin: (lineupId: string) => void;
  /** How many lineups are pinned for this map and side, shown or not: more than `lineups` holds when the filters hide some. */
  pinnedCount: number;
  onClearFilters: () => void;
}

/** Round mode: the lineups pinned for this map and side, one big card each, under a strip saying where you are and how to leave. */
export default function RoundModeBoard({ game, status, lineups, hasFailed, onRetry, onExit, onOpenLineup, onUnpin, pinnedCount, onClearFilters }: RoundModeBoardProps) {
  const { colors, spacing, fontSize } = useTheme();

  function renderEmpty() {
    if (lineups && pinnedCount > 0) {
      return (
        <EmptyState
          action={{ label: MAP_BOARD_MESSAGES.clearFilters, onPress: onClearFilters }}
          body={ROUND_MODE_MESSAGES.noneMatchBody}
          heading={ROUND_MODE_MESSAGES.noneMatchHeading(pinnedCount)}
        />
      );
    }
    if (lineups) {
      return <EmptyState action={{ label: ROUND_MODE_MESSAGES.backToLineups, onPress: onExit }} body={ROUND_MODE_MESSAGES.noPinsBody} heading={ROUND_MODE_MESSAGES.noPinsHeading} />;
    }
    if (hasFailed) {
      return <SectionError message={MAP_BOARD_MESSAGES.lineupsFailed} onRetry={onRetry} retryLabel={MAP_BOARD_MESSAGES.retry} retryingLabel={MAP_BOARD_MESSAGES.retrying} />;
    }
    return <RoundModeSkeleton />;
  }

  return (
    <FlatList
      ItemSeparatorComponent={ListSeparator}
      ListEmptyComponent={renderEmpty()}
      ListHeaderComponent={
        <View style={{ gap: spacing.sm, marginBottom: spacing.md }}>
          <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.mutedForeground }}>{status}</Text>
          <RoundModeButton label={ROUND_MODE_MESSAGES.exit} onPress={onExit} />
        </View>
      }
      contentContainerStyle={{ flexGrow: 1, padding: spacing.lg }}
      data={lineups ?? []}
      keyExtractor={(lineup) => lineup.id}
      renderItem={({ item }) => <RoundModeCard game={game} lineup={item} onPress={() => onOpenLineup(item.id)} onUnpin={() => onUnpin(item.id)} />}
      style={{ backgroundColor: colors.background }}
      testID="round-mode"
    />
  );
}
