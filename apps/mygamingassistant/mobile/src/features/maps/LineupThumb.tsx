import { Thumbnail, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { MAP_BOARD_MESSAGES } from "../../constants/gameBoard";
import { LINEUP_THUMB_HEIGHT, LINEUP_THUMB_WIDTH } from "../../constants/mapBoardLayout";

/** A small still from a lineup, or an empty box of the same size where it has none. Decorative: the row names the lineup. */
export default function LineupThumb({ url }: { url: string | null }) {
  const { colors, radius } = useTheme();
  const box = { width: LINEUP_THUMB_WIDTH, height: LINEUP_THUMB_HEIGHT, borderRadius: radius.sm };
  if (!url) return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[box, { backgroundColor: colors.muted }]} />;
  return <Thumbnail failedMessage={MAP_BOARD_MESSAGES.pictureFailed} hideFailedText source={{ uri: url }} style={box} />;
}
