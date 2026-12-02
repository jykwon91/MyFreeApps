import type { Agent, MapDetail } from "@mygamingassistant/api-client/types/game";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import type { MapBoardFilters } from "../../types/MapBoardFilters";
import type { SideFilter } from "../../types/SideFilter";
import type { UtilityOption } from "../../types/UtilityOption";
import MapFilters from "./MapFilters";
import MapMinimap from "./MapMinimap";

interface MapBoardHeaderProps {
  detail: MapDetail;
  filters: MapBoardFilters;
  onChange: (filters: MapBoardFilters) => void;
  sideSegments: readonly { value: SideFilter; label: string }[];
  agents: readonly Agent[];
  utilities: readonly UtilityOption[];
  zones: readonly UtilityOption[];
  onRetryPicture: () => void;
}

/** Above a map's lineups: its minimap, then what narrows them. */
export default function MapBoardHeader({ detail, onRetryPicture, ...filterProps }: MapBoardHeaderProps) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.lg }}>
      {detail.minimap_url ? <MapMinimap mapName={detail.name} onRetry={onRetryPicture} url={detail.minimap_url} /> : null}
      <MapFilters {...filterProps} />
    </View>
  );
}
