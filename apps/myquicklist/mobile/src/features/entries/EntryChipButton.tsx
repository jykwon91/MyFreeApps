import { Chip, MIN_TOUCH_TARGET } from "@platform/mobile";
import { ENTRY_COPY } from "@myquicklist/api-client/constants/copy";
import type { EntryChip } from "@myquicklist/api-client/types/entry/entry-chip";
import { Pressable } from "react-native";
import { CHIP_TONE_COLORS } from "../../constants/chipTone";
import { TEST_IDS } from "../../constants/testIds";

interface EntryChipButtonProps {
  chip: EntryChip;
  disabled: boolean;
  onPress: () => void;
}

/** Where a note is (or "Sorting…"), as the button that opens its move sheet. A full touch target tall. */
export default function EntryChipButton({ chip, disabled, onPress }: EntryChipButtonProps) {
  return (
    <Pressable
      accessibilityLabel={ENTRY_COPY.moveMenuLabel(chip.label)}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({ minHeight: MIN_TOUCH_TARGET, justifyContent: "center", opacity: disabled || pressed ? 0.6 : 1 })}
      testID={TEST_IDS.entryChip}
    >
      <Chip label={`${chip.label} ▾`} tone={CHIP_TONE_COLORS[chip.tone]} />
    </Pressable>
  );
}
