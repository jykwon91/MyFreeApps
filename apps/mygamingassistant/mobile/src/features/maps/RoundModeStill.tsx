import { Thumbnail, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { MAP_BOARD_MESSAGES } from "../../constants/gameBoard";
import { ROUND_CARD_ASPECT_RATIO } from "../../constants/mapBoardLayout";

/** A lineup's still at the width of a round-mode card, or an empty box of the same shape where it has none. Decorative: the card names the lineup. */
export default function RoundModeStill({ url }: { url: string | null }) {
  const { colors, radius } = useTheme();
  const box = { width: "100%", aspectRatio: ROUND_CARD_ASPECT_RATIO, borderRadius: radius.md } as const;
  if (!url) return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[box, { backgroundColor: colors.muted }]} />;
  return <Thumbnail failedMessage={MAP_BOARD_MESSAGES.pictureFailed} source={{ uri: url }} style={box} />;
}
