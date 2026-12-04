import type { ChipOption } from "@mygamingassistant/api-client/types/chipOption";
import { OptionSheet, PickerField } from "@platform/mobile";
import { useState } from "react";

interface ChoiceFieldProps<Value extends string> {
  label: string;
  options: readonly (ChipOption & { value: Value })[];
  value: Value;
  onSelect: (value: Value) => void;
}

/** One choice from a list: a field that shows it and opens the others in a sheet. */
export default function ChoiceField<Value extends string>({ label, options, value, onSelect }: ChoiceFieldProps<Value>) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <PickerField label={label} onPress={() => setIsOpen(true)} valueLabel={options.find((option) => option.value === value)?.label ?? value} />
      <OptionSheet
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        onSelect={(next) => {
          setIsOpen(false);
          onSelect(next);
        }}
        options={options}
        title={label}
        value={value}
      />
    </>
  );
}
