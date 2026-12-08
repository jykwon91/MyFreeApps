import type { QuestFilter } from "@mygamingassistant/api-client/wow/types/quests/questFilter";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import ActiveFilters from "../../../components/filters/ActiveFilters";
import FiltersButton from "../../../components/filters/FiltersButton";
import { QUESTS_TEST_IDS } from "../../../constants/wowQuests";
import { questFilterBarChips } from "../../../utils/questFilterBarChips";

interface QuestFilterBarProps {
  filter: QuestFilter;
  onChange: (patch: Partial<QuestFilter>) => void;
  onOpenFilters: () => void;
}

/** The Filters button, and the filters that are on. Wraps, so matches show above a keyboard. */
export default function QuestFilterBar({ filter, onChange, onOpenFilters }: QuestFilterBarProps) {
  const { spacing } = useTheme();
  const chips = questFilterBarChips(filter);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }} testID={QUESTS_TEST_IDS.filterBar}>
      <FiltersButton count={chips.length} onPress={onOpenFilters} />
      <ActiveFilters chips={chips} onRemove={(chip) => onChange(chip.clears)} />
    </View>
  );
}
