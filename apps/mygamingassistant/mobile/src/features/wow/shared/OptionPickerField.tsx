import { OptionSheet, PickerField, type SheetOption } from "@platform/mobile";
import { useState } from "react";
import { Keyboard } from "react-native";

interface OptionPickerFieldProps<Value extends string> {
  label: string;
  options: readonly SheetOption<Value>[];
  value: Value;
  onChange: (value: Value) => void;
  disabled?: boolean;
}

/** A field that shows the choice in use and opens the others in a sheet. */
export default function OptionPickerField<Value extends string>({ label, options, value, onChange, disabled = false }: OptionPickerFieldProps<Value>) {
  const [isOpen, setIsOpen] = useState(false);

  function open() {
    // Left up, a field's keyboard comes back over the screen when the sheet closes (Android).
    Keyboard.dismiss();
    setIsOpen(true);
  }

  return (
    <>
      <PickerField disabled={disabled} label={label} onPress={open} valueLabel={options.find((each) => each.value === value)?.label ?? ""} />
      <OptionSheet
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        onSelect={(next) => {
          setIsOpen(false);
          onChange(next);
        }}
        options={options}
        title={label}
        value={value}
      />
    </>
  );
}
