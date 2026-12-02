import { MIN_TOUCH_TARGET, SheetModal, SheetScrollView, useTheme } from "@platform/mobile";
import { Pressable, Text, View } from "react-native";
import { MAP_BOARD_MESSAGES } from "../../constants/gameBoard";
import type { BoardChipOptions } from "../../types/BoardChipOptions";
import type { MapBoardFilters } from "../../types/MapBoardFilters";
import { toggleAgent, toggleUtility, toggleZone, withoutSheetFilters } from "../../utils/mapFilters";
import FilterChipRow from "./FilterChipRow";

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

function SheetButton({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{ minHeight: MIN_TOUCH_TARGET, minWidth: MIN_TOUCH_TARGET, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.md }}
    >
      <Text style={{ fontSize: fontSize.md, color: colors.primary }}>{label}</Text>
    </Pressable>
  );
}

/** The filters beyond the side switch (agent, utility, area) in a sheet, so they don't push the lineups down. They apply as they're picked. */
export default function FiltersSheet({ isOpen, onClose, filters, onChange, options, activeCount, isValorant }: FiltersSheetProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <SheetModal isOpen={isOpen} onRequestClose={onClose}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: spacing.lg, paddingTop: spacing.sm }}>
        <Text accessibilityRole="header" style={{ flex: 1, fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
          {MAP_BOARD_MESSAGES.filters}
        </Text>
        {activeCount > 0 ? <SheetButton label={MAP_BOARD_MESSAGES.clear} onPress={() => onChange(withoutSheetFilters(filters))} /> : null}
        <SheetButton label={MAP_BOARD_MESSAGES.done} onPress={onClose} />
      </View>
      <SheetScrollView contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }}>
        <FilterChipRow
          hint={isValorant && !filters.agent ? MAP_BOARD_MESSAGES.agentHint : undefined}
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
