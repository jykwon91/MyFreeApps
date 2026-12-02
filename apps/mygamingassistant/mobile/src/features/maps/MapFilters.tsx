import type { Agent } from "@mygamingassistant/api-client/types/game";
import { SegmentedControl, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { MAP_BOARD_MESSAGES } from "../../constants/gameBoard";
import type { MapBoardFilters } from "../../types/MapBoardFilters";
import type { SideFilter } from "../../types/SideFilter";
import type { UtilityOption } from "../../types/UtilityOption";
import { toggleAgent, toggleUtility, toggleZone, withSide } from "../../utils/mapFilters";
import FilterChipRow from "./FilterChipRow";

interface MapFiltersProps {
  filters: MapBoardFilters;
  onChange: (filters: MapBoardFilters) => void;
  sideSegments: readonly { value: SideFilter; label: string }[];
  /** The agents with lineups on the map; empty outside Valorant. */
  agents: readonly Agent[];
  utilities: readonly UtilityOption[];
  zones: readonly UtilityOption[];
}

/** What narrows a map's lineups: side, then Valorant's agent, then utility, then the area the utility lands in. */
export default function MapFilters({ filters, onChange, sideSegments, agents, utilities, zones }: MapFiltersProps) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.md }}>
      <SegmentedControl
        accessibilityLabel={MAP_BOARD_MESSAGES.sideFilter}
        onChange={(side) => onChange(withSide(filters, side))}
        segments={sideSegments}
        value={filters.side}
      />
      <FilterChipRow
        label={MAP_BOARD_MESSAGES.agentFilter}
        onToggle={(agent) => onChange(toggleAgent(filters, agent))}
        options={agents.map((agent) => ({ value: agent.slug, label: agent.name }))}
        selected={[filters.agent]}
      />
      <FilterChipRow label={MAP_BOARD_MESSAGES.utilityFilter} onToggle={(utility) => onChange(toggleUtility(filters, utility))} options={utilities} selected={filters.utilities} />
      <FilterChipRow label={MAP_BOARD_MESSAGES.zoneFilter} onToggle={(zone) => onChange(toggleZone(filters, zone))} options={zones} selected={filters.zone ? [filters.zone] : []} />
    </View>
  );
}
