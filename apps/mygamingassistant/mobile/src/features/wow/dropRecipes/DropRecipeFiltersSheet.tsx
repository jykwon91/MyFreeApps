import {
  DROP_RECIPE_SOURCE_LABELS,
  DROP_RECIPE_SOURCES,
  DROP_RECIPE_TRADE_LABELS,
  DROP_RECIPE_TRADES,
} from "@mygamingassistant/api-client/wow/data/dropRecipes/dropRecipesConfig";
import { PLAYER_FACTION_OPTIONS } from "@mygamingassistant/api-client/wow/data/playerFactionOptions";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import type { DropRecipeFilters } from "@mygamingassistant/api-client/wow/types/dropRecipes/dropRecipeFilters";
import { KeyboardAwareScroll, SegmentedControl, SheetHeader, SheetModal, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import FilterChipRow from "../../../components/filters/FilterChipRow";
import { FILTER_MESSAGES } from "../../../constants/filters";
import { DROP_RECIPES_MESSAGES, DROP_RECIPES_TEST_IDS } from "../../../constants/wowDropRecipes";
import { dropRecipeFilterBarChips } from "../../../utils/dropRecipeFilterBarChips";

const SOURCE_OPTIONS = DROP_RECIPE_SOURCES.map((source) => ({ value: source, label: DROP_RECIPE_SOURCE_LABELS[source] }));
const TRADE_OPTIONS = DROP_RECIPE_TRADES.map((trade) => ({ value: trade, label: DROP_RECIPE_TRADE_LABELS[trade] }));
const FACTION_SEGMENTS = PLAYER_FACTION_OPTIONS.map((option) => ({ value: option.id, label: option.label }));

interface DropRecipeFiltersSheetProps {
  isOpen: boolean;
  onClose: () => void;
  filters: DropRecipeFilters;
  onChange: (patch: Partial<DropRecipeFilters>) => void;
}

/**
 * Where it drops and whether you can buy it (a chip picked again goes back to "all"), and your faction, which says whose
 * ground a mob stands on and which auction house to check. They apply as they are set; your faction is the saved one, shared with the other pages.
 */
export default function DropRecipeFiltersSheet({ isOpen, onClose, filters, onChange }: DropRecipeFiltersSheetProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [{ faction }, updatePlayer] = usePlayerSettings();
  const hasFilters = dropRecipeFilterBarChips(filters).length > 0;
  const clear = { label: FILTER_MESSAGES.clear, onPress: () => onChange({ source: null, trade: null }) };
  return (
    <SheetModal isOpen={isOpen} onRequestClose={onClose}>
      <SheetHeader actions={[...(hasFilters ? [clear] : []), { label: FILTER_MESSAGES.done, onPress: onClose }]} title={FILTER_MESSAGES.filters} />
      <KeyboardAwareScroll contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }} testID={DROP_RECIPES_TEST_IDS.filters}>
        <FilterChipRow
          label={DROP_RECIPES_MESSAGES.source}
          onToggle={(value) => onChange({ source: value === filters.source ? null : (DROP_RECIPE_SOURCES.find((source) => source === value) ?? null) })}
          options={SOURCE_OPTIONS}
          selected={filters.source ? [filters.source] : []}
        />
        <FilterChipRow
          label={DROP_RECIPES_MESSAGES.trade}
          onToggle={(value) => onChange({ trade: value === filters.trade ? null : (DROP_RECIPE_TRADES.find((trade) => trade === value) ?? null) })}
          options={TRADE_OPTIONS}
          selected={filters.trade ? [filters.trade] : []}
        />
        <View style={{ gap: spacing.xs }}>
          <Text accessibilityElementsHidden importantForAccessibility="no" style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.mutedForeground }}>
            {DROP_RECIPES_MESSAGES.faction}
          </Text>
          <SegmentedControl
            accessibilityLabel={DROP_RECIPES_MESSAGES.faction}
            onChange={(next) => updatePlayer({ faction: next })}
            role="radio"
            segments={FACTION_SEGMENTS}
            value={faction}
          />
        </View>
      </KeyboardAwareScroll>
    </SheetModal>
  );
}
