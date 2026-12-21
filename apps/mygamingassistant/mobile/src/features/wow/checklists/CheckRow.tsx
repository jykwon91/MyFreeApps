import { CheckboxBox, MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { CHECK_ROW_BOX_SIZE, CHECK_ROW_TEST_ID } from "../../../constants/wowChecklists";

interface CheckRowProps {
  /** The words beside the box ("Found"). */
  label: string;
  /** What a screen reader calls it, where the visible word alone wouldn't say what is ticked ("Found: Gnomish Engineering"). */
  accessibilityLabel?: string;
  isChecked: boolean;
  /** Shown and read, but can't be changed (a tick that comes from Battle.net). */
  isDisabled?: boolean;
  /** A line under the label that says more (why it can't be changed); also read as the control's hint. */
  hint?: string;
  /** A picture between the box and the words (the item's icon). */
  leading?: ReactNode;
  /** Beside the words, at the end of the row (a challenge's points). */
  trailing?: ReactNode;
  onToggle: () => void;
  testID?: string;
}

/** A tick box with its words, one control a touch target tall. A screen reader hears a checkbox with its state; the box itself is decoration. */
export default function CheckRow({ label, accessibilityLabel, isChecked, isDisabled = false, hint, leading, trailing, onToggle, testID = CHECK_ROW_TEST_ID }: CheckRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <Pressable
      accessibilityHint={hint}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: isChecked, disabled: isDisabled }}
      disabled={isDisabled}
      onPress={onToggle}
      style={({ pressed }) => ({ minHeight: MIN_TOUCH_TARGET, flexDirection: "row", alignItems: "center", gap: spacing.sm, opacity: pressed ? 0.6 : 1 })}
      testID={testID}
    >
      <CheckboxBox isChecked={isChecked} isDisabled={isDisabled} size={CHECK_ROW_BOX_SIZE} variant="filled" />
      {leading}
      <View style={{ flexShrink: 1, flexGrow: trailing ? 1 : 0 }}>
        <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{label}</Text>
        {hint ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{hint}</Text> : null}
      </View>
      {trailing}
    </Pressable>
  );
}
