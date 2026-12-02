import { MIN_TOUCH_TARGET, Thumbnail, useTheme } from "@platform/mobile";
import { useState } from "react";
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
  // A picture that failed offers its own retry, so the box stops being one control that opens it.
  const [hasFailed, setHasFailed] = useState(false);
  return (
    <Pressable
      accessible={!hasFailed}
      disabled={hasFailed}
      accessibilityHint={MAP_BOARD_MESSAGES.showMap}
      accessibilityLabel={`${mapName} minimap`}
      accessibilityRole="imagebutton"
      onPress={onOpen}
      style={{ minHeight: MIN_TOUCH_TARGET, minWidth: MIN_TOUCH_TARGET }}
    >
      <Thumbnail
        failedMessage={MAP_BOARD_MESSAGES.minimapFailed}
        hideFailedText
        onFailedChange={setHasFailed}
        onRetry={onRetry}
        resizeMode="contain"
        source={{ uri: url }}
        testID="minimap-thumb"
        style={{ width: MINIMAP_THUMB_SIZE, height: MINIMAP_THUMB_SIZE, borderRadius: radius.md, backgroundColor: colors.muted }}
      />
    </Pressable>
  );
}
