import type { SheetOption } from "@platform/mobile";
import { useMemo } from "react";
import { NO_CHOICE } from "../../../constants/wowSuggest";
import OptionPickerField from "../shared/OptionPickerField";

interface ChoicePickerFieldProps<Choice extends string> {
  label: string;
  options: readonly Choice[];
  labels: Readonly<Record<Choice, string>>;
  /** Undefined = nothing picked. */
  value: Choice | undefined;
  onChange: (value: Choice | undefined) => void;
  /** What picking nothing reads as. */
  emptyLabel: string;
  disabled?: boolean;
}

/** A field over a fixed set of values, with an empty choice to put one back to "not picked". */
export default function ChoicePickerField<Choice extends string>({ label, options, labels, value, onChange, emptyLabel, disabled }: ChoicePickerFieldProps<Choice>) {
  const sheetOptions = useMemo<SheetOption<Choice | "">[]>(
    () => [{ value: NO_CHOICE, label: emptyLabel }, ...options.map((option) => ({ value: option, label: labels[option] }))],
    [emptyLabel, options, labels],
  );
  return (
    <OptionPickerField
      disabled={disabled}
      label={label}
      onChange={(next) => onChange(options.find((option) => option === next))}
      options={sheetOptions}
      value={value ?? NO_CHOICE}
    />
  );
}
