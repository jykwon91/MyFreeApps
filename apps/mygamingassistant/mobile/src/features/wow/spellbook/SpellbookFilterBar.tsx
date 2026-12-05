import type { SpellbookFilters } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookFilters";
import type { SpellbookTab } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookTab";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import ActiveFilters from "../../../components/filters/ActiveFilters";
import FiltersButton from "../../../components/filters/FiltersButton";
import { SPELLBOOK_TEST_IDS } from "../../../constants/wowSpellbook";
import { spellbookFilterChips, withoutSpellbookFilter } from "../../../utils/spellbookFilterChips";

interface SpellbookFilterBarProps {
  filters: SpellbookFilters;
  tab: SpellbookTab | null;
  onChange: (patch: Partial<SpellbookFilters>) => void;
  onOpenSheet: () => void;
}

/** The Filters button, and the filters that are on. */
export default function SpellbookFilterBar({ filters, tab, onChange, onOpenSheet }: SpellbookFilterBarProps) {
  const { spacing } = useTheme();
  const chips = spellbookFilterChips(filters, tab);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }} testID={SPELLBOOK_TEST_IDS.filters}>
      <FiltersButton count={chips.length} onPress={onOpenSheet} />
      <ActiveFilters chips={chips} onRemove={(chip) => onChange(withoutSpellbookFilter(chip.kind))} />
    </View>
  );
}
