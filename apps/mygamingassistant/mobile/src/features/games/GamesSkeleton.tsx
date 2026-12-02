import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { GAMES_MESSAGES } from "../../constants/gameBoard";
import { GAME_SKELETON_CARDS } from "../../constants/mapBoardLayout";

/** Stands in for the games list: a card per game with its name and tagline. */
export default function GamesSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <LoadingRegion label={GAMES_MESSAGES.loading} style={{ gap: spacing.md }}>
      {Array.from({ length: GAME_SKELETON_CARDS }, (_, index) => (
        <View
          key={index}
          style={{ padding: spacing.lg, gap: spacing.sm, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
        >
          <Skeleton height={fontSize.lg} width="45%" />
          <Skeleton height={fontSize.sm} width="60%" />
        </View>
      ))}
    </LoadingRegion>
  );
}
