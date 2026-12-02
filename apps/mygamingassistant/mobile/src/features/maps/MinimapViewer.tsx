import { SectionError, SheetHeader, SheetModal, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Image, View } from "react-native";
import { MAP_BOARD_MESSAGES } from "../../constants/gameBoard";

interface MinimapViewerProps {
  isOpen: boolean;
  onClose: () => void;
  mapName: string;
  url: string;
}

/** The minimap at the size of the screen, for reading the zones the thumbnail is too small for. */
export default function MinimapViewer({ isOpen, onClose, mapName, url }: MinimapViewerProps) {
  const { spacing } = useTheme();
  const [hasFailed, setHasFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  function retry(): void {
    setHasFailed(false);
    setAttempt((current) => current + 1);
  }

  return (
    <SheetModal isOpen={isOpen} onRequestClose={onClose}>
      <SheetHeader actions={[{ label: MAP_BOARD_MESSAGES.done, accessibilityLabel: MAP_BOARD_MESSAGES.closeMap, onPress: onClose }]} title={mapName} />
      {hasFailed ? (
        <View style={{ padding: spacing.lg }}>
          <SectionError message={MAP_BOARD_MESSAGES.minimapFailed} onRetry={retry} retryLabel={MAP_BOARD_MESSAGES.retry} retryingLabel={MAP_BOARD_MESSAGES.retrying} />
        </View>
      ) : (
        <Image
          accessibilityLabel={`${mapName} minimap`}
          accessible
          key={attempt}
          onError={() => setHasFailed(true)}
          resizeMode="contain"
          source={{ uri: url }}
          style={{ flex: 1, margin: spacing.lg }}
        />
      )}
    </SheetModal>
  );
}
