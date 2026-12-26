import { HOLDINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/holdingsMessages";
import type { HoldingTotals } from "@mybookkeeper/api-client/types/investments/holding-totals";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { INVESTMENTS_SCREEN_MESSAGES as MESSAGES } from "../../constants/investments";
import HomeCard from "../home/HomeCard";
import MoneyRow from "../money/MoneyRow";
import InvestmentsMissingRow from "./InvestmentsMissingRow";
import { totalsGainHint } from "./holdingWords";

interface InvestmentsTotalsProps {
  totals: HoldingTotals;
  currency: string;
  /** No holding has a value (see hasNoKnownValue), so the total's zero is not a value. */
  isValueUnknown: boolean;
  /** Some holdings have no value (see hasPartialValue), so the total counts only the others. */
  isValuePartial: boolean;
}

/** What the holdings shown are worth, what they cost and how they've done, all as the server worked them out; a figure it can't work out is said so, not shown as zero. */
export default function InvestmentsTotals({ totals, currency, isValueUnknown, isValuePartial }: InvestmentsTotalsProps) {
  const { colors, fontSize } = useTheme();
  const gainHint = totalsGainHint(totals.gain_loss_cents, totals.gain_loss_percent);
  return (
    <HomeCard testID="investments-totals" title={MESSAGES.totalsTitle}>
      {isValueUnknown ? (
        <InvestmentsMissingRow label={MSG.totalValue} testID="investments-total-value" value={MESSAGES.totalValueNotAvailable} />
      ) : (
        <MoneyRow cents={totals.value_cents} currency={currency} isEmphasised label={MSG.totalValue} testID="investments-total-value" />
      )}
      {isValuePartial ? <Text style={{ color: colors.mutedForeground, fontSize: fontSize.xs }}>{MESSAGES.valuePartialCoverage}</Text> : null}
      {totals.cost_basis_cents === null ? (
        <InvestmentsMissingRow label={MSG.totalCostBasis} testID="investments-total-cost-basis" value={MESSAGES.notEntered} />
      ) : (
        <MoneyRow cents={totals.cost_basis_cents} currency={currency} label={MSG.totalCostBasis} testID="investments-total-cost-basis" />
      )}
      {totals.gain_loss_cents === null || gainHint === null ? (
        <InvestmentsMissingRow label={MSG.totalGainLoss} testID="investments-total-gain-loss" value={MESSAGES.gainLossNotAvailable} />
      ) : (
        <MoneyRow cents={totals.gain_loss_cents} currency={currency} hint={gainHint} label={MSG.totalGainLoss} testID="investments-total-gain-loss" />
      )}
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.xs }}>{MSG.gainLossCoverage}</Text>
    </HomeCard>
  );
}
