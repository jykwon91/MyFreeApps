import { ChipButton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { MAP_BOARD_MESSAGES, REMOVE_GLYPH } from "../../constants/gameBoard";
import type { ActiveFilterChip } from "../../types/ActiveFilterChip";

interface ActiveFiltersProps {
  chips: readonly ActiveFilterChip[];
  onRemove: (chip: ActiveFilterChip) => void;
}

/** The filters that are on, each a chip that removes itself when tapped. */
export default function ActiveFilters({ chips, onRemove }: ActiveFiltersProps) {
  const { spacing } = useTheme();
  if (chips.length === 0) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }} testID="active-filters">
      {chips.map((chip) => (
        <ChipButton
          accessibilityLabel={`${MAP_BOARD_MESSAGES.removeFilter}: ${chip.label}`}
          key={`${chip.kind}:${chip.value}`}
          label={`${chip.label} ${REMOVE_GLYPH}`}
          onPress={() => onRemove(chip)}
        />
      ))}
    </View>
  );
}
