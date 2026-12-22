import { WORLD_MAP_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/worldMapCopy";
import { formatCoord } from "@mygamingassistant/api-client/wow/worldMap/geometry";
import { LoadingButton, SheetHeader, SheetModal, SheetScrollView, useCopyText, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text } from "react-native";
import { SHEET_DONE_LABEL } from "../../../constants/sheet";
import { MAP_MESSAGES, MAP_TEST_IDS } from "../../../constants/wowMap";
import type { MapPress } from "../../../types/MapPress";

interface MapPressSheetProps {
  press: MapPress | null;
  /** The zone the press was on is the one you're in (or you haven't said): "I'm here" saves straight away. */
  isOwnZone: boolean;
  onSetPosition: (press: MapPress) => void;
  onClose: () => void;
}

/**
 * A long press on a zone: say you're standing there, or copy its coordinates. Browsing a zone that isn't yours
 * asks first, so a stray press never moves your saved position.
 */
export default function MapPressSheet({ press, isOwnZone, onSetPosition, onClose }: MapPressSheetProps) {
  const { colors, spacing, fontSize } = useTheme();
  const copy = useCopyText();
  const [isAsking, setIsAsking] = useState(false);
  const x = press ? formatCoord(press.x) : "";
  const y = press ? formatCoord(press.y) : "";

  function close() {
    setIsAsking(false);
    onClose();
  }

  function setHere() {
    if (!press) return;
    if (!isOwnZone && !isAsking) {
      setIsAsking(true);
      return;
    }
    setIsAsking(false);
    onSetPosition(press);
  }

  return (
    <SheetModal isOpen={press !== null} onRequestClose={close} testID={MAP_TEST_IDS.pressSheet}>
      <SheetHeader actions={[{ label: SHEET_DONE_LABEL, onPress: close }]} title={MAP_MESSAGES.pressTitle(x, y)} />
      <SheetScrollView contentContainerStyle={{ gap: spacing.md, padding: spacing.lg }}>
        {isAsking && press ? (
          <>
            <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{WORLD_MAP_COPY.positionQuestion(press.mapName, x, y)}</Text>
            <LoadingButton onPress={setHere}>{WORLD_MAP_COPY.setPositionHere}</LoadingButton>
            <LoadingButton onPress={() => setIsAsking(false)} variant="secondary">
              {WORLD_MAP_COPY.cancel}
            </LoadingButton>
          </>
        ) : (
          <>
            <LoadingButton onPress={setHere}>{MAP_MESSAGES.imHere(x, y)}</LoadingButton>
            <LoadingButton onPress={() => copy(MAP_MESSAGES.coordinates(x, y), MAP_MESSAGES.copied, MAP_MESSAGES.copyFailed)} variant="secondary">
              {MAP_MESSAGES.copyCoordinates}
            </LoadingButton>
          </>
        )}
      </SheetScrollView>
    </SheetModal>
  );
}
