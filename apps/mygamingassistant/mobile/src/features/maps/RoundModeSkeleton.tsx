import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { ROUND_MODE_MESSAGES } from "../../constants/boardPins";
import { ROUND_CARD_ASPECT_RATIO } from "../../constants/mapBoardLayout";

/** Round mode while the lineups load: a card's two stills and its two lines. */
export default function RoundModeSkeleton() {
  const { spacing, radius, fontSize } = useTheme();
  return (
    <LoadingRegion label={ROUND_MODE_MESSAGES.loading}>
      <View style={{ gap: spacing.sm, padding: spacing.md }}>
        <Skeleton borderRadius={radius.md} height="auto" style={{ aspectRatio: ROUND_CARD_ASPECT_RATIO }} />
        <Skeleton borderRadius={radius.md} height="auto" style={{ aspectRatio: ROUND_CARD_ASPECT_RATIO }} />
        <Skeleton height={fontSize.lg} width="60%" />
        <Skeleton height={fontSize.md} width="35%" />
      </View>
    </LoadingRegion>
  );
}
