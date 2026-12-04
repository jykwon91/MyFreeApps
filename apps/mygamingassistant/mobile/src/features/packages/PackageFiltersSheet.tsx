import type { Game, GameMap } from "@mygamingassistant/api-client/types/game";
import { SheetHeader, SheetModal, SheetScrollView, useTheme } from "@platform/mobile";
import FilterChipRow from "../../components/filters/FilterChipRow";
import { FILTER_MESSAGES } from "../../constants/filters";
import { PACKAGES_MESSAGES } from "../../constants/packages";
import type { PackageFilters } from "../../types/PackageFilters";
import { sideOptions, toggleMap, toggleSide } from "../../utils/packageFilters";

interface PackageFiltersSheetProps {
  isOpen: boolean;
  onClose: () => void;
  filters: PackageFilters;
  onChange: (filters: PackageFilters) => void;
  game: Game | undefined;
  maps: readonly GameMap[];
  /** Says why there are no maps to pick from yet: loading, or failed. */
  mapsHint: string | undefined;
  /** How many of the sheet's filters are on; Clear shows only when there are some. */
  activeCount: number;
}

/** The selected game's map and side, in a sheet so they don't push the packages down. They apply as they're picked. */
export default function PackageFiltersSheet({ isOpen, onClose, filters, onChange, game, maps, mapsHint, activeCount }: PackageFiltersSheetProps) {
  const { spacing } = useTheme();
  return (
    <SheetModal isOpen={isOpen} onRequestClose={onClose}>
      <SheetHeader
        actions={[
          ...(activeCount > 0 ? [{ label: FILTER_MESSAGES.clear, onPress: () => onChange({ ...filters, mapId: "", side: "" }) }] : []),
          { label: FILTER_MESSAGES.done, onPress: onClose },
        ]}
        title={FILTER_MESSAGES.filters}
      />
      <SheetScrollView contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }}>
        <FilterChipRow
          hint={maps.length === 0 ? mapsHint : undefined}
          label={PACKAGES_MESSAGES.mapFilter}
          onToggle={(mapId) => onChange(toggleMap(filters, mapId))}
          options={maps.map((map) => ({ value: map.id, label: map.name }))}
          selected={[filters.mapId]}
        />
        <FilterChipRow
          label={PACKAGES_MESSAGES.sideFilter}
          onToggle={(side) => onChange(toggleSide(filters, side))}
          options={sideOptions(game)}
          selected={[filters.side]}
        />
      </SheetScrollView>
    </SheetModal>
  );
}
