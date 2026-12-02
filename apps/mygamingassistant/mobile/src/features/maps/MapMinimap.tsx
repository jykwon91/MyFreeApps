import { Thumbnail, useTheme } from "@platform/mobile";
import { MAP_BOARD_MESSAGES } from "../../constants/gameBoard";

interface MapMinimapProps {
  mapName: string;
  url: string;
  onRetry: () => void;
}

/** The map's minimap, whole and square, above its lineups. */
export default function MapMinimap({ mapName, url, onRetry }: MapMinimapProps) {
  const { colors, radius } = useTheme();
  return (
    <Thumbnail
      accessibilityLabel={`${mapName} minimap`}
      failedMessage={MAP_BOARD_MESSAGES.minimapFailed}
      onRetry={onRetry}
      resizeMode="contain"
      source={{ uri: url }}
      style={{ width: "100%", aspectRatio: 1, borderRadius: radius.md, backgroundColor: colors.muted }}
    />
  );
}
