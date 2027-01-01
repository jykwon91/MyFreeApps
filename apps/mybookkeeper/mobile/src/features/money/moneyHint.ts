import { formatAccountBalance } from "@mybookkeeper/api-client/utils/financialAccountFormat";
import type { MoneyHint } from "../../types/MoneyHint";
import { spokenBalance } from "./moneySpeech";

/** A hint that words an amount, printed with its symbol and read out in words. */
export function amountHint(words: (amount: string) => string, cents: number, currency: string): MoneyHint {
  return { shown: words(formatAccountBalance(cents, currency)), spoken: words(spokenBalance(cents, currency)) };
}

/** A hint with no amount in it, read as printed. */
export function plainHint(text: string): MoneyHint {
  return { shown: text, spoken: text };
}
