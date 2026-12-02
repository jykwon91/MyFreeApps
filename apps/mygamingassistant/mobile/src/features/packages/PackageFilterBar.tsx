import type { ChipOption } from "@mygamingassistant/api-client/types/chipOption";
import type { Game, GameMap } from "@mygamingassistant/api-client/types/game";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PACKAGES_MESSAGES } from "../../constants/packages";
import type { PackageFilters } from "../../types/PackageFilters";
import { sideOptions, toggleValue, withGame } from "../../utils/packageFilters";
import FilterChipRow from "../maps/FilterChipRow";

interface PackageFilterBarProps {
  filters: PackageFilters;
  games: readonly Game[];
  maps: readonly GameMap[];
  selectedGame: Game | undefined;
  onChange: (filters: PackageFilters) => void;
}

/** The website's game, map and side selects, as chips. Map and side wait for a game, as there. */
export default function PackageFilterBar({ filters, games, maps, selectedGame, onChange }: PackageFilterBarProps) {
  const { colors, spacing, fontSize } = useTheme();
  const gameOptions: ChipOption[] = games.map((game) => ({ value: game.id, label: game.name }));
  const mapOptions: ChipOption[] = maps.map((map) => ({ value: map.id, label: map.name }));
  return (
    <View style={{ gap: spacing.md }}>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{PACKAGES_MESSAGES.hint}</Text>
      <FilterChipRow
        label={PACKAGES_MESSAGES.gameFilter}
        onToggle={(value) => onChange(withGame(filters, value))}
        options={gameOptions}
        selected={[filters.gameId]}
      />
      {selectedGame ? (
        <>
          <FilterChipRow
            label={PACKAGES_MESSAGES.mapFilter}
            onToggle={(value) => onChange({ ...filters, mapId: toggleValue(filters.mapId, value) })}
            options={mapOptions}
            selected={[filters.mapId]}
          />
          <FilterChipRow
            label={PACKAGES_MESSAGES.sideFilter}
            onToggle={(value) => onChange({ ...filters, side: toggleValue(filters.side, value as PackageFilters["side"]) })}
            options={sideOptions(selectedGame)}
            selected={[filters.side]}
          />
        </>
      ) : null}
    </View>
  );
}
