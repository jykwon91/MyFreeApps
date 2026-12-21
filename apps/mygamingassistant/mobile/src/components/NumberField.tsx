import { FIELD_PRESETS, FormField } from "@platform/mobile";
import { useEffect, useRef, useState } from "react";
import { Keyboard } from "react-native";
import { NEGATIVE_NUMBER_KEYBOARD, NUMBER_FIELD_MESSAGES } from "../constants/numberField";
import type { EmptiedNumber } from "../types/EmptiedNumber";
import type { NumberDraftRefusal } from "../types/NumberDraft";
import { parseNumberDraft } from "../utils/parseNumberDraft";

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
  /**
   * When `onChange` is told. "change" (the default) is as each valid number is typed. "end" is when the field is left
   * or submitted or the keyboard is put away, and when the screen goes away with a valid number typed: for a value where one typed on the way to
   * another (a 6 before a 60) would count as a choice. Text it refuses is never handed over.
   */
  commitOn?: "change" | "end";
  /** What it says under text it refuses, where the usual line doesn't fit the field. */
  invalidMessage?: string;
  /**
   * A caller that clears the value counts this up. Text typed and not yet handed over (a refused or unfinished number) goes back to
   * `value`, and nothing is handed over, so a Clear leaves no part of what was typed behind. A fresh `key` would hand it over on unmount.
   */
  clearToken?: number;
  /** Decimal places it takes (a decimal pad when above 0). Left out, whole numbers. */
  decimals?: number;
}

const toText = (value: number | null) => (value === null ? "" : String(value));

/** The value the caller will hold once what has been handed over arrives: the last handed over, which may be null. */
function heldAfter(onTheWay: readonly (number | null)[], value: number | null): number | null {
  const last = onTheWay.at(-1);
  return last === undefined ? value : last;
}

/**
 * A number field that keeps what is being typed. Text that isn't a number in range stays on the screen without
 * taking effect; leaving the field puts the value in use back.
 */
export default function NumberField({ label, value, onChange, min, max, hint, emptiedAs = null, commitOn = "change", invalidMessage, clearToken = 0, decimals = 0 }: NumberFieldProps) {
  const [text, setText] = useState(toText(value));
  const [lastValue, setLastValue] = useState(value);
  const [valueOnEntry, setValueOnEntry] = useState(value);
  // What typing has handed over that hasn't come back as `value` yet, oldest first. A caller may be slow about it.
  const [onTheWay, setOnTheWay] = useState<readonly (number | null)[]>([]);
  const [lastClearToken, setLastClearToken] = useState(clearToken);
  const draft = parseNumberDraft(text, min, max, decimals);
  if (clearToken !== lastClearToken) {
    setLastClearToken(clearToken);
    setOnTheWay([]);
    setValueOnEntry(value);
    setText(toText(value));
  }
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

  // What the unmount below needs: the latest of these, which it can't close over.
  const latest = useRef({ text, value, onTheWay, onChange });
  useEffect(() => {
    latest.current = { text, value, onTheWay, onChange };
  });
  useEffect(
    () => () => {
      if (commitOn !== "end") return;
      const { text: last, value: lastValue, onTheWay: handed, onChange: tell } = latest.current;
      const typed = parseNumberDraft(last, min, max, decimals);
      if (typed.kind === "valid" && typed.value !== heldAfter(handed, lastValue)) tell(typed.value);
    },
    [commitOn, min, max, decimals],
  );

  function refusalMessage(reason: NumberDraftRefusal): string {
    if (reason === "grouping") return NUMBER_FIELD_MESSAGES.leaveOutComma(text.trim());
    if (invalidMessage) return invalidMessage;
    return decimals > 0 ? NUMBER_FIELD_MESSAGES.outOfRangeDecimals(min, max, decimals) : NUMBER_FIELD_MESSAGES.outOfRange(min, max);
  }

  function hand(applied: number | null) {
    setOnTheWay([...onTheWay, applied]);
    onChange(applied);
  }

  /** Hands over a number in range, or an emptied field where that amounts to something; any other text goes back to the value in use. */
  function commit() {
    const typed = parseNumberDraft(text, min, max, decimals);
    let applied: number | null | undefined;
    if (typed.kind === "valid") applied = typed.value;
    else if (typed.kind === "empty" && emptiedAs !== "valueOnEntry") applied = emptiedAs;
    if (applied !== undefined && applied !== heldAfter(onTheWay, value)) hand(applied);
    setText(toText(applied === undefined ? value : applied));
  }

  // The Android back key hides the number pad without leaving the field, so no blur comes: hiding it counts as leaving.
  const commitRef = useRef(commit);
  useEffect(() => {
    commitRef.current = commit;
  });
  useEffect(() => {
    if (commitOn !== "end") return undefined;
    const subscription = Keyboard.addListener("keyboardDidHide", () => commitRef.current());
    return () => subscription.remove();
  }, [commitOn]);

  function type(next: string) {
    setText(next);
    if (commitOn === "end") return;
    const typed = parseNumberDraft(next, min, max, decimals);
    let applied = valueOnEntry;
    if (typed.kind === "valid") applied = typed.value;
    else if (typed.kind === "empty" && emptiedAs !== "valueOnEntry") applied = emptiedAs;
    if (applied === heldAfter(onTheWay, value)) return;
    hand(applied);
  }

  function leave() {
    setOnTheWay([]);
    setText(toText(value));
  }

  const preset = decimals > 0 ? FIELD_PRESETS.decimal : FIELD_PRESETS.wholeNumber;
  return (
    <FormField
      {...preset}
      // The number pads have no minus sign.
      keyboardType={min < 0 ? NEGATIVE_NUMBER_KEYBOARD : preset.keyboardType}
      error={draft.kind === "invalid" ? refusalMessage(draft.reason) : undefined}
      hint={hint}
      label={label}
      onBlur={commitOn === "end" ? commit : leave}
      onChangeText={type}
      onFocus={() => setValueOnEntry(value)}
      onSubmitEditing={commitOn === "end" ? commit : undefined}
      value={text}
    />
  );
}
