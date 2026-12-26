import type { Holding } from "@mybookkeeper/api-client/types/investments/holding";
import { formatAccountBalance, formatAccountDate } from "@mybookkeeper/api-client/utils/financialAccountFormat";
import { formatPrice, formatQuantity, formatShare, gainLossDirection } from "@mybookkeeper/api-client/utils/holdingFormat";
import { INVESTMENTS_SCREEN_MESSAGES as MESSAGES } from "../../constants/investments";
import type { MoneyHint } from "../../types/MoneyHint";
import { spokenBalance } from "../money/moneySpeech";
import { spokenPrice } from "./spokenPrice";

/** How an amount and a share of a total are written: printed with symbols, or as a screen reader should say them. */
interface Writer {
  money: (cents: number, currency: string) => string;
  price: (price: string, currency: string) => string;
  share: (percent: number) => string;
  /** Between the parts of one line: a dot on screen, which a screen reader would say aloud, so a comma in speech. */
  join: string;
}

const PRINTED: Writer = { money: (cents, currency) => formatAccountBalance(cents, currency), price: formatPrice, share: formatShare, join: " · " };
const SPOKEN: Writer = {
  money: spokenBalance,
  price: spokenPrice,
  share: (percent) => MESSAGES.spokenShare(formatShare(percent)),
  join: ", ",
};

/** A share of a total, without a sign: the words say whether it is a gain or a loss. */
function unsignedShare(percent: number | null, write: Writer): string | null {
  return percent === null ? null : write.share(Math.abs(percent));
}

function directionWords(cents: number, percent: number | null, write: Writer): string {
  const direction = gainLossDirection(cents);
  const share = unsignedShare(percent, write);
  if (direction === "gain") return MESSAGES.gainOf(share);
  if (direction === "loss") return MESSAGES.lossOf(share);
  return MESSAGES.noGainOrLoss;
}

function gainLossLine(cents: number, percent: number | null, currency: string, write: Writer): string {
  const direction = gainLossDirection(cents);
  if (direction === "flat") return MESSAGES.noGainOrLoss;
  const share = unsignedShare(percent, write);
  const amount = write.money(Math.abs(cents), currency);
  return direction === "gain" ? MESSAGES.gainAmount(amount, share) : MESSAGES.lossAmount(amount, share);
}

function positionWords(holding: Holding, write: Writer): string {
  const { quantity, price, currency } = holding;
  const shares = quantity === null ? null : formatQuantity(quantity);
  if (shares !== null && price !== null) return MESSAGES.sharesAt(shares, write.price(price, currency));
  const sharesPart = shares === null ? MESSAGES.sharesNotAvailable : MESSAGES.sharesOnly(shares);
  const pricePart = price === null ? MESSAGES.priceNotAvailable : MESSAGES.priceIs(write.price(price, currency));
  return [sharesPart, pricePart].join(write.join);
}

function priceDateWords(holding: Holding): string | null {
  if (holding.price === null || holding.price_as_of === null) return null;
  const date = formatAccountDate(holding.price_as_of);
  return holding.is_price_stale ? MESSAGES.oldPriceFrom(date) : MESSAGES.priceFrom(date);
}

function costAndGainWords(holding: Holding, write: Writer): string {
  const { cost_basis_cents: cost, gain_loss_cents: gain, gain_loss_percent: percent, currency } = holding;
  const costWords = cost === null ? MESSAGES.costBasisMissing : MESSAGES.costBasisIs(write.money(cost, currency));
  return gain === null ? costWords : [costWords, gainLossLine(gain, percent, currency, write)].join(write.join);
}

/** The lines of one holding below its value, one per line: what it is, how much of it at what price, and what it cost and has done. */
function holdingLines(holding: Holding, showAccount: boolean, write: Writer): string[] {
  const identity = [holding.ticker_symbol ? holding.name : null, showAccount ? holding.account_name : null].filter(Boolean).join(write.join);
  const position = [positionWords(holding, write), priceDateWords(holding)].filter(Boolean).join(write.join);
  return [identity, position, costAndGainWords(holding, write)].filter((line) => line !== "");
}

/** The lines under a holding's value: printed with symbols, and spoken with amounts in words ("minus" for a negative). */
export function holdingHint(holding: Holding, showAccount: boolean): MoneyHint {
  return {
    shown: holdingLines(holding, showAccount, PRINTED).join("\n"),
    spoken: holdingLines(holding, showAccount, SPOKEN).join(". "),
  };
}

/** What the totals' gain or loss means in words, printed and spoken; null while it can't be told. */
export function totalsGainHint(cents: number | null, percent: number | null): MoneyHint | null {
  if (cents === null) return null;
  return { shown: directionWords(cents, percent, PRINTED), spoken: directionWords(cents, percent, SPOKEN) };
}

/** A share of the value shown, printed and spoken, for one type of holding. */
export function allocationHint(percent: number | null): MoneyHint | null {
  if (percent === null) return null;
  return { shown: MESSAGES.ofValueShown(formatShare(percent)), spoken: MESSAGES.ofValueShown(SPOKEN.share(percent)) };
}
