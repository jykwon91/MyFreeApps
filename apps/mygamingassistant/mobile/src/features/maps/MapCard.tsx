import type { GameMap } from "@mygamingassistant/api-client/types/game";
import { MIN_TOUCH_TARGET, Thumbnail, useTheme } from "@platform/mobile";
import { Pressable, Text, View } from "react-native";
import { MAPS_MESSAGES } from "../../constants/gameBoard";
import { CARD_TITLE_MAX_FONT_SCALE, MAP_CARD_PICTURE_SIZE } from "../../constants/mapBoardLayout";
import { resolveMediaUrl } from "../../utils/mediaUrl";

interface MapCardProps {
  map: GameMap;
  onPress: () => void;
}

/** One map on a game's map grid: its minimap picture, when it has one, and its name. */
export default function MapCard({ map, onPress }: MapCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const pictureUrl = resolveMediaUrl(map.minimap_url);
  const pictureStyle = { width: MAP_CARD_PICTURE_SIZE, height: MAP_CARD_PICTURE_SIZE, borderRadius: radius.sm };
  return (
    <Pressable
      accessibilityLabel={map.name}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: MIN_TOUCH_TARGET,
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
        padding: spacing.md,
        borderWidth: 1,
        borderRadius: radius.md,
        borderColor: colors.border,
        backgroundColor: pressed ? colors.muted : colors.card,
      })}
    >
      {pictureUrl ? (
        <Thumbnail failedMessage={MAPS_MESSAGES.imageFailed} hideFailedText source={{ uri: pictureUrl }} style={pictureStyle} />
      ) : (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[pictureStyle, { backgroundColor: colors.muted }]} />
      )}
      <Text maxFontSizeMultiplier={CARD_TITLE_MAX_FONT_SCALE} style={{ fontSize: fontSize.md, fontWeight: "500", color: colors.foreground, textAlign: "center" }}>{map.name}</Text>
    </Pressable>
  );
}
