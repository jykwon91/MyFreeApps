import { FIELD_PRESETS, FormField } from "@platform/mobile";
import { useState } from "react";
import { NUMBER_FIELD_MESSAGES } from "../constants/numberField";
import { parseWholeNumberDraft } from "../utils/parseWholeNumberDraft";

interface NumberFieldProps {
  label: string;
  value: number | null;
  /** Told each whole number in range as it's typed, and null when the field is emptied. */
  onChange: (value: number | null) => void;
  min: number;
  max: number;
  hint?: string;
}

const toText = (value: number | null) => (value === null ? "" : String(value));

/**
 * A whole-number field that keeps what is being typed. Text that isn't a number in range stays on the screen and
 * changes nothing; leaving the field puts the value in use back.
 */
export default function NumberField({ label, value, onChange, min, max, hint }: NumberFieldProps) {
  const [text, setText] = useState(toText(value));
  const [lastValue, setLastValue] = useState(value);
  const draft = parseWholeNumberDraft(text, min, max);
  // A value changed from outside (Clear, a link) replaces the text, unless the text already says it.
  if (value !== lastValue) {
    setLastValue(value);
    const alreadySaid = value === null ? draft.kind === "empty" : draft.kind === "valid" && draft.value === value;
    if (!alreadySaid) setText(toText(value));
  }

  function type(next: string) {
    setText(next);
    const typed = parseWholeNumberDraft(next, min, max);
    if (typed.kind === "valid") onChange(typed.value);
    else if (typed.kind === "empty") onChange(null);
  }

  return (
    <FormField
      {...FIELD_PRESETS.wholeNumber}
      error={draft.kind === "invalid" ? NUMBER_FIELD_MESSAGES.outOfRange(min, max) : undefined}
      hint={hint}
      label={label}
      onBlur={() => setText(toText(value))}
      onChangeText={type}
      value={text}
    />
  );
}
