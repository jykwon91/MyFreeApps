import type { ChipOption } from "@mygamingassistant/api-client/types/chipOption";
import type { Game } from "@mygamingassistant/api-client/types/game";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import ActiveFilters from "../../components/filters/ActiveFilters";
import FilterChipRow from "../../components/filters/FilterChipRow";
import FiltersButton from "../../components/filters/FiltersButton";
import { PACKAGES_MESSAGES } from "../../constants/packages";
import type { PackageFilterChip } from "../../types/PackageFilterChip";
import type { PackageFilters } from "../../types/PackageFilters";
import { toggleMap, withGame } from "../../utils/packageFilters";

interface PackageFilterBarProps {
  filters: PackageFilters;
  games: readonly Game[];
  /** Says why there are no games to pick from yet: loading, or failed. */
  gamesHint: string | undefined;
  chips: readonly PackageFilterChip[];
  /** How many of the sheet's filters (map and side) are on. */
  sheetCount: number;
  onChange: (filters: PackageFilters) => void;
  onOpenSheet: () => void;
}

/** Above the packages: which game, then (once one is picked) the Filters button for its map and side and the filters that are on. */
export default function PackageFilterBar({ filters, games, gamesHint, chips, sheetCount, onChange, onOpenSheet }: PackageFilterBarProps) {
  const { colors, spacing, fontSize } = useTheme();
  const gameOptions: ChipOption[] = [{ value: "", label: PACKAGES_MESSAGES.allGames }, ...games.map((game) => ({ value: game.id, label: game.name }))];
  return (
    <View style={{ gap: spacing.md }}>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{PACKAGES_MESSAGES.hint}</Text>
      <FilterChipRow
        hint={gamesHint}
        label={PACKAGES_MESSAGES.gameFilter}
        onToggle={(gameId) => onChange(withGame(filters, gameId === filters.gameId ? "" : gameId))}
        options={gameOptions}
        selected={[filters.gameId]}
      />
      {filters.gameId ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
          <FiltersButton count={sheetCount} onPress={onOpenSheet} />
          <ActiveFilters
            chips={chips}
            onRemove={(chip) => onChange(chip.kind === "map" ? toggleMap(filters, chip.value) : { ...filters, side: "" })}
          />
        </View>
      ) : null}
    </View>
  );
}
