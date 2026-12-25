import type { MoneyHint } from "../../types/MoneyHint";
import { spokenBalance } from "./moneySpeech";

/** What a screen reader says for a name and its amount, then the hint line: the amount in words, with "minus" for a negative. */
export function moneyRowLabel(label: string, cents: number, currency: string, hint?: MoneyHint): string {
  return `${label}, ${spokenBalance(cents, currency)}${hint ? `. ${hint.spoken}` : ""}`;
}
