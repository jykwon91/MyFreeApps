import { CASH_FLOW_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/cashFlowMessages";
import type { CashFlow } from "@mybookkeeper/api-client/types/cash-flow/cash-flow";
import { LoadMoreFooter, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { CASH_FLOW_LOAD_MORE_MESSAGES, CASH_FLOW_MONTHS_PAGE, CASH_FLOW_SCREEN_MESSAGES as MESSAGES } from "../../constants/cashFlow";
import { monthName } from "../../lib/localDate";
import HomeCard from "../home/HomeCard";
import MoneyRow from "../money/MoneyRow";
import { useShowMore } from "../money/useShowMore";

interface CashFlowMonthsProps {
  cashFlow: CashFlow;
}

/** Every month in the range, newest first, with what came in, what went out and the net. */
export default function CashFlowMonths({ cashFlow }: CashFlowMonthsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const newestFirst = [...cashFlow.months].reverse();
  const { shown, count, total, hasMore, showMore } = useShowMore(newestFirst, CASH_FLOW_MONTHS_PAGE);

  return (
    <HomeCard testID="cash-flow-months" title={MESSAGES.monthsTitle}>
      {shown.map((month) => (
        <View key={month.month} style={{ gap: spacing.xs }} testID="cash-flow-month">
          <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: fontSize.md, fontWeight: "600" }}>{monthName(month.month, "long")}</Text>
          <MoneyRow cents={month.money_in_cents} currency={cashFlow.currency} label={MSG.moneyIn} testID={`cash-flow-month-${month.month}-in`} />
          <MoneyRow cents={month.money_out_cents} currency={cashFlow.currency} label={MSG.moneyOut} testID={`cash-flow-month-${month.month}-out`} />
          <MoneyRow cents={month.mortgages_loans_cents} currency={cashFlow.currency} label={MSG.mortgagesLoans} testID={`cash-flow-month-${month.month}-loans`} />
          <MoneyRow cents={month.net_cents} currency={cashFlow.currency} isEmphasised label={MSG.net} testID={`cash-flow-month-${month.month}-net`} />
        </View>
      ))}
      {hasMore ? <LoadMoreFooter isError={false} isLoading={false} messages={CASH_FLOW_LOAD_MORE_MESSAGES} onLoadMore={showMore} shown={count} total={total} /> : null}
    </HomeCard>
  );
}
