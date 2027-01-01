import type { HoldingList } from "@mybookkeeper/api-client/types/investments/holding-list";
import { gainLossDirection } from "@mybookkeeper/api-client/utils/holdingFormat";
import { INVESTMENTS_SCREEN_MESSAGES as MESSAGES } from "../../constants/investments";
import { spokenBalance } from "../money/moneySpeech";
import { hasNoKnownValue, hasPartialValue } from "@mybookkeeper/api-client/utils/holdingValueCoverage";

/** How the totals' gain or loss stands, from the server's own figure, as the totals card states it; null when the server has none. */
function standing(holdings: HoldingList): string | null {
  const { gain_loss_cents: cents } = holdings.totals;
  const direction = gainLossDirection(cents);
  if (cents === null || direction === null) return null;
  if (direction === "flat") return MESSAGES.announceFlat;
  const amount = spokenBalance(Math.abs(cents), holdings.currency);
  return direction === "gain" ? MESSAGES.announceUp(amount) : MESSAGES.announceDown(amount);
}

/** What a screen reader says after the account changes: the account, what its holdings are worth and how they have done, or that there are none, or that it couldn't load (no `holdings`). */
export function investmentsAnnouncement(account: string, holdings: HoldingList | undefined): string {
  if (!holdings) return MESSAGES.announceCouldntLoad(account);
  if (holdings.holdings.length === 0) return MESSAGES.announceNoHoldings(account);
  const value = hasNoKnownValue(holdings.totals) ? MESSAGES.announceValueUnknown : spokenBalance(holdings.totals.value_cents, holdings.currency);
  const note = hasPartialValue(holdings.totals) ? MESSAGES.announceValuePartial : null;
  return MESSAGES.announceHoldings(account, value, [note, standing(holdings)]);
}
