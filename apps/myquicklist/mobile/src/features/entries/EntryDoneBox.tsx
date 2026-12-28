import { CheckboxBox, MIN_TOUCH_TARGET } from "@platform/mobile";
import { ENTRY_COPY } from "@myquicklist/api-client/constants/copy";
import { Pressable } from "react-native";
import { CHECKBOX_SIZE } from "../../constants/entryRow";
import { TEST_IDS } from "../../constants/testIds";

interface EntryDoneBoxProps {
  text: string;
  done: boolean;
  disabled: boolean;
  onToggle: (done: boolean) => void;
}

/** A checklist note's done box, a full touch target around the drawn box. */
export default function EntryDoneBox({ text, done, disabled, onToggle }: EntryDoneBoxProps) {
  return (
    <Pressable
      accessibilityLabel={ENTRY_COPY.doneLabel(text)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done, disabled }}
      disabled={disabled}
      onPress={() => onToggle(!done)}
      style={{ minWidth: MIN_TOUCH_TARGET, minHeight: MIN_TOUCH_TARGET, alignItems: "center", justifyContent: "center" }}
      testID={TEST_IDS.entryDone}
    >
      <CheckboxBox isChecked={done} isDisabled={disabled} size={CHECKBOX_SIZE} variant="filled" />
    </Pressable>
  );
}
