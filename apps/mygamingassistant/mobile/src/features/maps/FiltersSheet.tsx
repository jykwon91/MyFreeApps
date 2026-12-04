import { SheetHeader, SheetModal, SheetScrollView, useTheme } from "@platform/mobile";
import FilterChipRow from "../../components/filters/FilterChipRow";
import { FILTER_MESSAGES } from "../../constants/filters";
import { MAP_BOARD_MESSAGES } from "../../constants/gameBoard";
import type { BoardChipOptions } from "../../types/BoardChipOptions";
import type { MapBoardFilters } from "../../types/MapBoardFilters";
import { toggleAgent, toggleUtility, toggleZone, withoutSheetFilters } from "../../utils/mapFilters";

interface FiltersSheetProps {
  isOpen: boolean;
  onClose: () => void;
  filters: MapBoardFilters;
  onChange: (filters: MapBoardFilters) => void;
  options: BoardChipOptions;
  /** How many of the sheet's filters are on; Clear shows only when there are some. */
  activeCount: number;
  /** Valorant only: abilities wait on an agent, so the agent row says so. */
  isValorant: boolean;
}

/** The filters beyond the side switch (agent, utility, area) in a sheet, so they don't push the lineups down. They apply as they're picked. */
export default function FiltersSheet({ isOpen, onClose, filters, onChange, options, activeCount, isValorant }: FiltersSheetProps) {
  const { spacing } = useTheme();
  return (
    <SheetModal isOpen={isOpen} onRequestClose={onClose}>
      <SheetHeader
        actions={[
          ...(activeCount > 0 ? [{ label: FILTER_MESSAGES.clear, onPress: () => onChange(withoutSheetFilters(filters)) }] : []),
          { label: FILTER_MESSAGES.done, onPress: onClose },
        ]}
        title={FILTER_MESSAGES.filters}
      />
      <SheetScrollView contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }}>
        <FilterChipRow
          hint={isValorant && !filters.agent && options.agents.length > 0 ? MAP_BOARD_MESSAGES.agentHint : undefined}
          label={MAP_BOARD_MESSAGES.agentFilter}
          onToggle={(agent) => onChange(toggleAgent(filters, agent))}
          options={options.agents}
          selected={[filters.agent]}
        />
        <FilterChipRow
          label={MAP_BOARD_MESSAGES.utilityFilter}
          onToggle={(utility) => onChange(toggleUtility(filters, utility))}
          options={options.utilities}
          selected={filters.utilities}
        />
        <FilterChipRow
          label={MAP_BOARD_MESSAGES.zoneFilter}
          onToggle={(zone) => onChange(toggleZone(filters, zone))}
          options={options.zones}
          selected={filters.zone ? [filters.zone] : []}
        />
      </SheetScrollView>
    </SheetModal>
  );
}
