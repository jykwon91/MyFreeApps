import { SheetHeader, SheetModal, Thumbnail, useTheme } from "@platform/mobile";
import { SHEET_DONE_LABEL } from "../../constants/sheet";
import { MAP_BOARD_MESSAGES } from "../../constants/gameBoard";

interface MinimapViewerProps {
  isOpen: boolean;
  onClose: () => void;
  mapName: string;
  url: string;
  onRetry: () => void;
}

/** The minimap at the size of the screen, for reading the zones the thumbnail is too small for. */
export default function MinimapViewer({ isOpen, onClose, mapName, url, onRetry }: MinimapViewerProps) {
  const { spacing } = useTheme();
  return (
    <SheetModal isOpen={isOpen} onRequestClose={onClose}>
      <SheetHeader actions={[{ label: SHEET_DONE_LABEL, accessibilityLabel: MAP_BOARD_MESSAGES.closeMap, onPress: onClose }]} title={mapName} />
      <Thumbnail
        accessibilityLabel={`${mapName} minimap`}
        failedMessage={MAP_BOARD_MESSAGES.minimapFailed}
        onRetry={onRetry}
        resizeMode="contain"
        retryLabel={MAP_BOARD_MESSAGES.retry}
        source={{ uri: url }}
        style={{ flex: 1, margin: spacing.lg }}
        testID="minimap-viewer-image"
      />
    </SheetModal>
  );
}
