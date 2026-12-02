import { Thumbnail, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { MAP_BOARD_MESSAGES } from "../../constants/gameBoard";

const THUMB_WIDTH = 64;
const THUMB_HEIGHT = 40;

/** A small still from a lineup, or an empty box of the same size where it has none. Decorative: the row names the lineup. */
export default function LineupThumb({ url }: { url: string | null }) {
  const { colors, radius } = useTheme();
  const box = { width: THUMB_WIDTH, height: THUMB_HEIGHT, borderRadius: radius.sm };
  if (!url) return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[box, { backgroundColor: colors.muted }]} />;
  return <Thumbnail failedMessage={MAP_BOARD_MESSAGES.pictureFailed} hideFailedText source={{ uri: url }} style={box} />;
}
