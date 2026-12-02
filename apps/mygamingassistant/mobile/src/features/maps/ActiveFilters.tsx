import { ChipButton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { MAP_BOARD_MESSAGES, REMOVE_GLYPH } from "../../constants/gameBoard";

/** What a removable chip needs; the map board's and the package list's both fit. */
interface ChipSpec {
  kind: string;
  value: string;
  label: string;
}

interface ActiveFiltersProps<T extends ChipSpec> {
  chips: readonly T[];
  onRemove: (chip: T) => void;
}

/** The filters that are on, each a chip that removes itself when tapped. */
export default function ActiveFilters<T extends ChipSpec>({ chips, onRemove }: ActiveFiltersProps<T>) {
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
