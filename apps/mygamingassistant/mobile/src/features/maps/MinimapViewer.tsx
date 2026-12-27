import type { MapZone } from "@mygamingassistant/api-client/types/game";
import { Banner, SectionError, SheetHeader, SheetModal, SheetScrollView, useAfterSheetCloses, useAnnouncement, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MAP_BOARD_MESSAGES } from "../../constants/gameBoard";
import { MINIMAP_MESSAGES } from "../../constants/minimap";
import { SHEET_DONE_LABEL } from "../../constants/sheet";
import type { MinimapPin } from "../../types/MinimapPin";
import type { MinimapPinMode } from "../../types/MinimapPinMode";
import type { MinimapPinsView } from "../../types/MinimapPinsView";
import MinimapCanvas from "./MinimapCanvas";
import MinimapClusterList from "./MinimapClusterList";
import MinimapPinModeBar from "./MinimapPinModeBar";
import MinimapZoneList from "./MinimapZoneList";

interface MinimapViewerProps {
  isOpen: boolean;
  onClose: () => void;
  mapName: string;
  url: string;
  /** Asks for the map again (its picture didn't load). */
  onRetryPicture: () => void;
  pins: MinimapPinsView;
  onPinModeChange: (mode: MinimapPinMode | null) => void;
  /** Narrows the board to a zone, or lets go of it when it already is. */
  onToggleZone: (zone: MapZone) => void;
  /** Asks for the lineup counts again; resolves when they have loaded or failed. */
  onRetryCounts: () => Promise<unknown>;
  /** Opens a pinned lineup, once the viewer has closed. */
  onOpenLineup: (lineupId: string) => void;
}

/**
 * The minimap at the size of the screen, for reading the zones the thumbnail is too small for: zoomable, with each
 * zone shaded by how many lineups it has and each lineup pinned where it is thrown from and lands. A tap on a zone
 * narrows the board to it; a tap on a pin opens that lineup, and on a numbered badge lists the lineups under it.
 */
export default function MinimapViewer({ isOpen, onClose, mapName, url, onRetryPicture, pins, onPinModeChange, onToggleZone, onRetryCounts, onOpenLineup }: MinimapViewerProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { bottom: bottomInset } = useSafeAreaInsets();
  // The address that failed, so a fresh one (after the map is asked for again) gets a fresh try.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [openCluster, setOpenCluster] = useState<readonly MinimapPin[] | null>(null);
  // A lineup opened while the viewer is still up would open underneath it on iOS, so it waits for the viewer to go.
  const { closeThen, handleClosed } = useAfterSheetCloses(onClose);
  const hasFailed = failedUrl === url;
  const activeZone = pins.zones.find((zone) => zone.slug === pins.activeZoneSlug);

  function retryPicture() {
    setFailedUrl(null);
    setAttempt((current) => current + 1);
    onRetryPicture();
  }

  function openLineup(lineupId: string) {
    setOpenCluster(null);
    closeThen(() => onOpenLineup(lineupId));
  }

  function changeMode(mode: MinimapPinMode | null) {
    setOpenCluster(null);
    onPinModeChange(mode);
  }

  let caption: string = MINIMAP_MESSAGES.zoneHint;
  if (activeZone) caption = MINIMAP_MESSAGES.zoneActive(activeZone.name);
  else if (pins.densityStatus === "loading") caption = MINIMAP_MESSAGES.countsLoading;

  // Read on opening and when it changes (a zone picked or let go), on both platforms; a live region would be Android's only. The viewer stays mounted while closed, and then says nothing.
  useAnnouncement(isOpen ? caption : undefined, "polite");

  return (
    <SheetModal isOpen={isOpen} onClosed={handleClosed} onRequestClose={onClose}>
      <SheetHeader actions={[{ label: SHEET_DONE_LABEL, accessibilityLabel: MAP_BOARD_MESSAGES.closeMap, onPress: onClose }]} title={mapName} />
      {hasFailed ? (
        <SheetScrollView contentContainerStyle={{ gap: spacing.lg, padding: spacing.lg }}>
          <SectionError message={MAP_BOARD_MESSAGES.minimapFailed} onRetry={retryPicture} retryLabel={MAP_BOARD_MESSAGES.retry} retryingLabel={MAP_BOARD_MESSAGES.retrying} />
          <MinimapZoneList activeZoneSlug={pins.activeZoneSlug} density={pins.density} onToggleZone={onToggleZone} zones={pins.zones} />
        </SheetScrollView>
      ) : (
        <View style={{ flex: 1, gap: spacing.sm, padding: spacing.lg, paddingBottom: spacing.lg + bottomInset }}>
          <MinimapPinModeBar mode={pins.pinMode} onChange={changeMode} />
          {pins.densityStatus === "failed" ? <Banner actions={[{ label: MAP_BOARD_MESSAGES.retry, onPress: onRetryCounts }]} message={MINIMAP_MESSAGES.countsFailed} /> : null}
          <View style={{ flex: 1 }}>
            <MinimapCanvas
              attempt={attempt}
              mapName={mapName}
              onOpenCluster={setOpenCluster}
              onOpenLineup={openLineup}
              onPictureFailed={() => setFailedUrl(url)}
              onTapNothing={() => setOpenCluster(null)}
              onToggleZone={onToggleZone}
              pins={pins}
              url={url}
            />
            {openCluster ? <MinimapClusterList onClose={() => setOpenCluster(null)} onOpenLineup={openLineup} pins={openCluster} /> : null}
          </View>
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
            {caption}
          </Text>
        </View>
      )}
    </SheetModal>
  );
}
