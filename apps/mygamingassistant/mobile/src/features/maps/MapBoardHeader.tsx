import type { MapDetail } from "@mygamingassistant/api-client/types/game";
import type { SideFilter } from "@mygamingassistant/api-client/types/sideFilter";
import { useTheme } from "@platform/mobile";
import { useState } from "react";
import { View } from "react-native";
import ActiveFilters from "../../components/filters/ActiveFilters";
import type { ActiveFilterChip } from "../../types/ActiveFilterChip";
import type { SideSegment } from "../../types/SideSegment";
import { resolveMediaUrl } from "../../utils/mediaUrl";
import MapMinimap from "./MapMinimap";
import MinimapViewer from "./MinimapViewer";
import SideSwitch from "./SideSwitch";

interface MapBoardHeaderProps {
  detail: MapDetail;
  side: SideFilter;
  sideSegments: readonly SideSegment[];
  onSideChange: (side: SideFilter) => void;
  activeChips: readonly ActiveFilterChip[];
  onRemoveChip: (chip: ActiveFilterChip) => void;
  onRetryPicture: () => void;
}

/** Above a map's lineups: a small minimap with the side switch beside it, then the filters that are on. */
export default function MapBoardHeader({ detail, side, sideSegments, onSideChange, activeChips, onRemoveChip, onRetryPicture }: MapBoardHeaderProps) {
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
      {minimapUrl ? <MinimapViewer isOpen={isMapOpen} mapName={detail.name} onClose={() => setIsMapOpen(false)} onRetry={onRetryPicture} url={minimapUrl} /> : null}
    </View>
  );
}
