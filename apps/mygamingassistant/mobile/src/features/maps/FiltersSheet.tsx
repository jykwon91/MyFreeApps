import { SheetHeader, SheetModal, SheetScrollView, useTheme } from "@platform/mobile";
import FilterChipRow from "../../components/filters/FilterChipRow";
import { LOADOUT_MESSAGES } from "../../constants/boardPins";
import { FILTER_MESSAGES } from "../../constants/filters";
import { MAP_BOARD_MESSAGES } from "../../constants/gameBoard";
import type { BoardLoadout } from "../../types/BoardLoadout";
import type { BoardChipOptions } from "../../types/BoardChipOptions";
import type { MapBoardFilters } from "../../types/MapBoardFilters";
import AgentChipGroups from "./AgentChipGroups";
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
  /** The utilities carried this round, kept per side; they narrow the lineups with the utility chips. */
  loadout: BoardLoadout;
}

/** The filters beyond the side switch (agent, utility, area) in a sheet, so they don't push the lineups down. They apply as they're picked. */
export default function FiltersSheet({ isOpen, onClose, filters, onChange, options, activeCount, isValorant, loadout }: FiltersSheetProps) {
  const { spacing } = useTheme();

  function clearAll(): void {
    onChange(withoutSheetFilters(filters));
    loadout.clear();
  }

  return (
    <SheetModal isOpen={isOpen} onRequestClose={onClose}>
      <SheetHeader
        actions={[
          ...(activeCount > 0 ? [{ label: FILTER_MESSAGES.clear, onPress: () => clearAll() }] : []),
          { label: FILTER_MESSAGES.done, onPress: onClose },
        ]}
        title={FILTER_MESSAGES.filters}
      />
      <SheetScrollView contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }}>
        <AgentChipGroups
          groups={options.agentGroups}
          hint={isValorant && !filters.agent && options.agents.length > 0 ? MAP_BOARD_MESSAGES.agentHint : undefined}
          onToggle={(agent) => onChange(toggleAgent(filters, agent))}
          selected={filters.agent}
        />
        <FilterChipRow
          label={MAP_BOARD_MESSAGES.utilityFilter}
          onToggle={(utility) => onChange(toggleUtility(filters, utility))}
          options={options.utilities}
          selected={filters.utilities}
        />
        <FilterChipRow
          hint={options.loadout.length > 0 ? LOADOUT_MESSAGES.hint : undefined}
          label={LOADOUT_MESSAGES.label}
          onToggle={loadout.toggle}
          options={options.loadout}
          selected={loadout.loadout}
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
