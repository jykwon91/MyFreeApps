import { FIELD_PRESETS, FormField } from "@platform/mobile";
import { useState } from "react";
import { NUMBER_FIELD_MESSAGES } from "../constants/numberField";
import type { EmptiedNumber } from "../types/EmptiedNumber";
import { parseWholeNumberDraft } from "../utils/parseWholeNumberDraft";

interface NumberFieldProps {
  label: string;
  value: number | null;
  /**
   * Told each whole number in range as it's typed, and `emptiedAs` when the field is emptied. Text it refuses hands back
   * the value in use when the field was entered, so a first digit on the way to "65" doesn't stay applied.
   */
  onChange: (value: number | null) => void;
  /** What an emptied field hands over. Left out, null. */
  emptiedAs?: EmptiedNumber;
  min: number;
  max: number;
  hint?: string;
}

const toText = (value: number | null) => (value === null ? "" : String(value));

/**
 * A whole-number field that keeps what is being typed. Text that isn't a number in range stays on the screen without
 * taking effect; leaving the field puts the value in use back.
 */
export default function NumberField({ label, value, onChange, min, max, hint, emptiedAs = null }: NumberFieldProps) {
  const [text, setText] = useState(toText(value));
  const [lastValue, setLastValue] = useState(value);
  const [valueOnEntry, setValueOnEntry] = useState(value);
  // What typing has handed over that hasn't come back as `value` yet, oldest first. A caller may be slow about it.
  const [onTheWay, setOnTheWay] = useState<readonly (number | null)[]>([]);
  const draft = parseWholeNumberDraft(text, min, max);
  // A value changed from outside (Clear, a link) replaces the text. One this field's typing caused leaves it alone.
  if (value !== lastValue) {
    setLastValue(value);
    const arrived = onTheWay.indexOf(value);
    setOnTheWay(arrived === -1 ? [] : onTheWay.slice(arrived + 1));
    if (arrived === -1) {
      setValueOnEntry(value);
      setText(toText(value));
    }
  }

  function type(next: string) {
    setText(next);
    const typed = parseWholeNumberDraft(next, min, max);
    let applied = valueOnEntry;
    if (typed.kind === "valid") applied = typed.value;
    else if (typed.kind === "empty" && emptiedAs !== "valueOnEntry") applied = emptiedAs;
    const last = onTheWay.at(-1);
    if (applied === (last === undefined ? value : last)) return;
    setOnTheWay([...onTheWay, applied]);
    onChange(applied);
  }

  function leave() {
    setOnTheWay([]);
    setText(toText(value));
  }

  return (
    <FormField
      {...FIELD_PRESETS.wholeNumber}
      error={draft.kind === "invalid" ? NUMBER_FIELD_MESSAGES.outOfRange(min, max) : undefined}
      hint={hint}
      label={label}
      onBlur={leave}
      onChangeText={type}
      onFocus={() => setValueOnEntry(value)}
      value={text}
    />
  );
}
