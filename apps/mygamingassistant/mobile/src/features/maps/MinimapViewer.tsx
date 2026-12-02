import { MIN_TOUCH_TARGET, SheetModal, useTheme } from "@platform/mobile";
import { Image, Pressable, Text, View } from "react-native";
import { MAP_BOARD_MESSAGES } from "../../constants/gameBoard";

interface MinimapViewerProps {
  isOpen: boolean;
  onClose: () => void;
  mapName: string;
  url: string;
}

/** The minimap at the size of the screen, for reading the zones the thumbnail is too small for. */
export default function MinimapViewer({ isOpen, onClose, mapName, url }: MinimapViewerProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <SheetModal isOpen={isOpen} onRequestClose={onClose}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: spacing.lg, paddingTop: spacing.sm }}>
        <Text accessibilityRole="header" style={{ flex: 1, fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
          {mapName}
        </Text>
        <Pressable
          accessibilityLabel={MAP_BOARD_MESSAGES.closeMap}
          accessibilityRole="button"
          onPress={onClose}
          style={{ minHeight: MIN_TOUCH_TARGET, minWidth: MIN_TOUCH_TARGET, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.md }}
        >
          <Text style={{ fontSize: fontSize.md, color: colors.primary }}>{MAP_BOARD_MESSAGES.done}</Text>
        </Pressable>
      </View>
      <Image accessibilityLabel={`${mapName} minimap`} resizeMode="contain" source={{ uri: url }} style={{ flex: 1, margin: spacing.lg }} />
    </SheetModal>
  );
}
