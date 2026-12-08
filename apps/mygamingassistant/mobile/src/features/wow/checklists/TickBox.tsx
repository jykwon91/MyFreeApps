import { CheckboxBox, MIN_TOUCH_TARGET } from "@platform/mobile";
import { Pressable } from "react-native";
import { CHECK_ROW_BOX_SIZE } from "../../../constants/wowChecklists";

interface TickBoxProps {
  /** What a screen reader calls it ("Step 2 of 4, The Defias Brotherhood"): there are no words beside the box. */
  accessibilityLabel: string;
  hint?: string;
  isChecked: boolean;
  /** Shown and read, but can't be changed (a tick that comes from Battle.net). */
  isDisabled?: boolean;
  onToggle: () => void;
  testID?: string;
}

/** A tick box on its own, a touch target square, for a row whose words beside it are a link. A screen reader hears a checkbox with its state. */
export default function TickBox({ accessibilityLabel, hint, isChecked, isDisabled = false, onToggle, testID }: TickBoxProps) {
  return (
    <Pressable
      accessibilityHint={hint}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: isChecked, disabled: isDisabled }}
      disabled={isDisabled}
      onPress={onToggle}
      style={({ pressed }) => ({ width: MIN_TOUCH_TARGET, minHeight: MIN_TOUCH_TARGET, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
      testID={testID}
    >
      <CheckboxBox isChecked={isChecked} isDisabled={isDisabled} size={CHECK_ROW_BOX_SIZE} variant="filled" />
    </Pressable>
  );
}
