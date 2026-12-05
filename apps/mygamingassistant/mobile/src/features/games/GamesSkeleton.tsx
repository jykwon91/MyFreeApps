import { LoadingRegion, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { GAMES_MESSAGES } from "../../constants/gameBoard";
import { GAME_NAME_LINE_HEIGHT, GAME_SKELETON_CARDS, GAME_TAGLINE_LINE_HEIGHT } from "../../constants/mapBoardLayout";
import GameSkeletonLine from "./GameSkeletonLine";

/** Stands in for the games list: a card per game with its name and tagline. */
export default function GamesSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <LoadingRegion label={GAMES_MESSAGES.loading} style={{ gap: spacing.md }}>
      {Array.from({ length: GAME_SKELETON_CARDS }, (_, index) => (
        <View
          key={index}
          style={{ padding: spacing.lg, gap: spacing.xs, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
        >
          <GameSkeletonLine testID="game-skeleton-name" textStyle={{ fontSize: fontSize.lg, lineHeight: GAME_NAME_LINE_HEIGHT }} width="45%" />
          <GameSkeletonLine testID="game-skeleton-tagline" textStyle={{ fontSize: fontSize.sm, lineHeight: GAME_TAGLINE_LINE_HEIGHT }} width="60%" />
        </View>
      ))}
    </LoadingRegion>
  );
}
