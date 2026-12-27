import type { MapDetail, MapZone } from "@mygamingassistant/api-client/types/game";
import type { SideFilter } from "@mygamingassistant/api-client/types/sideFilter";
import { useTheme } from "@platform/mobile";
import { useState } from "react";
import { View } from "react-native";
import ActiveFilters from "../../components/filters/ActiveFilters";
import { ROUND_MODE_MESSAGES } from "../../constants/boardPins";
import type { ActiveFilterChip } from "../../types/ActiveFilterChip";
import type { MinimapPinMode } from "../../types/MinimapPinMode";
import type { MinimapPinsView } from "../../types/MinimapPinsView";
import type { SideSegment } from "../../types/SideSegment";
import { resolveMediaUrl } from "../../utils/mediaUrl";
import MapMinimap from "./MapMinimap";
import MinimapViewer from "./MinimapViewer";
import RoundModeButton from "./RoundModeButton";
import SideSwitch from "./SideSwitch";

interface MapBoardHeaderProps {
  detail: MapDetail;
  side: SideFilter;
  sideSegments: readonly SideSegment[];
  onSideChange: (side: SideFilter) => void;
  activeChips: readonly ActiveFilterChip[];
  onRemoveChip: (chip: ActiveFilterChip) => void;
  onRetryPicture: () => void;
  /** Opens round mode, which shows this many pinned lineups for the map and side. */
  round: { pinnedCount: number; onEnter: () => void };
  /** What the full-screen minimap shows over the picture, and what its taps do. */
  minimap: {
    pins: MinimapPinsView;
    onPinModeChange: (mode: MinimapPinMode | null) => void;
    onToggleZone: (zone: MapZone) => void;
    onRetryCounts: () => Promise<unknown>;
    onOpenLineup: (lineupId: string) => void;
  };
}

/** Above a map's lineups: a small minimap (which opens full screen, with the lineups pinned on it) with the side switch beside it, then the filters that are on. */
export default function MapBoardHeader({ detail, side, sideSegments, onSideChange, activeChips, onRemoveChip, onRetryPicture, minimap, round }: MapBoardHeaderProps) {
  const { spacing } = useTheme();
  const [isMapOpen, setIsMapOpen] = useState(false);
  const minimapUrl = resolveMediaUrl(detail.minimap_url);
  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        {minimapUrl ? <MapMinimap mapName={detail.name} onOpen={() => setIsMapOpen(true)} onRetry={onRetryPicture} url={minimapUrl} /> : null}
        <View style={{ flex: 1 }}>
          <SideSwitch onChange={onSideChange} segments={sideSegments} value={side} />
        </View>
      </View>
      <ActiveFilters chips={activeChips} onRemove={onRemoveChip} />
      <RoundModeButton accessibilityLabel={ROUND_MODE_MESSAGES.enterLabel(round.pinnedCount)} label={`${ROUND_MODE_MESSAGES.enter} · ${round.pinnedCount} pinned`} onPress={round.onEnter} />
      {minimapUrl ? (
        <MinimapViewer
          isOpen={isMapOpen}
          mapName={detail.name}
          onClose={() => setIsMapOpen(false)}
          onOpenLineup={minimap.onOpenLineup}
          onPinModeChange={minimap.onPinModeChange}
          onRetryCounts={minimap.onRetryCounts}
          onRetryPicture={onRetryPicture}
          onToggleZone={minimap.onToggleZone}
          pins={minimap.pins}
          url={minimapUrl}
        />
      ) : null}
    </View>
  );
}
