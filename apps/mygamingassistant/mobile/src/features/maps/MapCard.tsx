import type { GameMap } from "@mygamingassistant/api-client/types/game";
import { MIN_TOUCH_TARGET, Thumbnail, useTheme } from "@platform/mobile";
import { Pressable, Text, View } from "react-native";
import { MAPS_MESSAGES } from "../../constants/gameBoard";

const THUMBNAIL_SIZE = 48;

interface MapCardProps {
  map: GameMap;
  onPress: () => void;
}

/** One map on a game's map grid: its minimap picture, when it has one, and its name. */
export default function MapCard({ map, onPress }: MapCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const pictureStyle = { width: THUMBNAIL_SIZE, height: THUMBNAIL_SIZE, borderRadius: radius.sm };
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
      {map.minimap_url ? (
        <Thumbnail failedMessage={MAPS_MESSAGES.imageFailed} hideFailedText source={{ uri: map.minimap_url }} style={pictureStyle} />
      ) : (
        <View style={[pictureStyle, { backgroundColor: colors.muted }]} />
      )}
      <Text style={{ fontSize: fontSize.md, fontWeight: "500", color: colors.foreground, textTransform: "capitalize", textAlign: "center" }}>{map.name}</Text>
    </Pressable>
  );
}
