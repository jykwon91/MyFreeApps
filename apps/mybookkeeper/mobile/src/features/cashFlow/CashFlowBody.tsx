import { CASH_FLOW_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/cashFlowMessages";
import type { CashFlow } from "@mybookkeeper/api-client/types/cash-flow/cash-flow";
import { EmptyState, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { CASH_FLOW_SCREEN_MESSAGES as MESSAGES } from "../../constants/cashFlow";
import MoneyRow from "../money/MoneyRow";
import CashBasisNote from "../moneyViews/CashBasisNote";
import HomeCard from "../home/HomeCard";
import CashFlowChart from "./CashFlowChart";
import CashFlowMonths from "./CashFlowMonths";

interface CashFlowBodyProps {
  cashFlow: CashFlow;
}

/** The totals over the range, then each month as bars and as rows. The totals are the server's, which are the sums of the months listed. */
export default function CashFlowBody({ cashFlow }: CashFlowBodyProps) {
  const { spacing } = useTheme();
  const { totals, currency } = cashFlow;
  const isEmpty = totals.money_in_cents === 0 && totals.money_out_cents === 0;
  return (
    <View style={{ gap: spacing.lg }} testID="cash-flow-body">
      <CashBasisNote bankHistoryStart={cashFlow.bank_history_start} />
      <HomeCard testID="cash-flow-totals" title={MESSAGES.totalsTitle}>
        <MoneyRow cents={totals.money_in_cents} currency={currency} label={MSG.moneyIn} testID="cash-flow-total-in" />
        <MoneyRow cents={totals.money_out_cents} currency={currency} label={MSG.moneyOut} testID="cash-flow-total-out" />
        <MoneyRow cents={totals.mortgages_loans_cents} currency={currency} label={MSG.mortgagesLoans} testID="cash-flow-total-loans" />
        <MoneyRow cents={totals.net_cents} currency={currency} isEmphasised label={MSG.net} testID="cash-flow-total-net" />
      </HomeCard>
      {isEmpty ? (
        <EmptyState body={MESSAGES.emptyBody} heading={MESSAGES.emptyHeading} />
      ) : (
        <>
          <CashFlowChart cashFlow={cashFlow} />
          <CashFlowMonths cashFlow={cashFlow} />
        </>
      )}
    </View>
  );
}
