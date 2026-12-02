import { MIN_TOUCH_TARGET, Thumbnail, useTheme } from "@platform/mobile";
import { Pressable } from "react-native";
import { MAP_BOARD_MESSAGES } from "../../constants/gameBoard";
import { MINIMAP_THUMB_SIZE } from "../../constants/mapBoardLayout";

interface MapMinimapProps {
  mapName: string;
  url: string;
  onOpen: () => void;
  onRetry: () => void;
}

/** The map's minimap as a small picture beside the side switch; tapping it opens it full screen. */
export default function MapMinimap({ mapName, url, onOpen, onRetry }: MapMinimapProps) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      accessibilityHint={MAP_BOARD_MESSAGES.showMap}
      accessibilityLabel={`${mapName} minimap`}
      accessibilityRole="imagebutton"
      onPress={onOpen}
      style={{ minHeight: MIN_TOUCH_TARGET, minWidth: MIN_TOUCH_TARGET }}
    >
      <Thumbnail
        failedMessage={MAP_BOARD_MESSAGES.minimapFailed}
        hideFailedText
        onRetry={onRetry}
        resizeMode="contain"
        source={{ uri: url }}
        style={{ width: MINIMAP_THUMB_SIZE, height: MINIMAP_THUMB_SIZE, borderRadius: radius.md, backgroundColor: colors.muted }}
      />
    </Pressable>
  );
}
