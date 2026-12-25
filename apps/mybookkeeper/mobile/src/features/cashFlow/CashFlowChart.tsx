import type { CashFlow } from "@mybookkeeper/api-client/types/cash-flow/cash-flow";
import { CASH_FLOW_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/cashFlowMessages";
import { axisMoney } from "@mybookkeeper/api-client/utils/axisMoney";
import { cashFlowChartRows } from "@mybookkeeper/api-client/utils/cashFlowChartRows";
import { formatAccountBalance } from "@mybookkeeper/api-client/utils/financialAccountFormat";
import { GroupedBarChart, useTheme } from "@platform/mobile";
import { CASH_FLOW_SCREEN_MESSAGES as MESSAGES } from "../../constants/cashFlow";
import { HOME_CHART_HEIGHT } from "../../constants/home";
import { monthName } from "../../lib/localDate";
import HomeCard from "../home/HomeCard";

interface CashFlowChartProps {
  cashFlow: CashFlow;
}

/** Money in beside money out for every month in the range, from the existing grouped bars; net and the loan part sit in each month's row. */
export default function CashFlowChart({ cashFlow }: CashFlowChartProps) {
  const { colors } = useTheme();
  const months = cashFlow.months;
  const first = months[0];
  const last = months[months.length - 1];
  if (!first || !last) return null;
  const rows = cashFlowChartRows(months);
  const money = (cents: number) => formatAccountBalance(cents, cashFlow.currency);
  const summary = MESSAGES.chartSummary(MESSAGES.rangeSpoken[cashFlow.range], monthName(first.month, "long"), monthName(last.month, "long"));

  return (
    <HomeCard testID="cash-flow-chart-card" title={MESSAGES.chartTitle}>
      <GroupedBarChart
        accessibilityLabel={summary}
        formatValue={axisMoney}
        groups={rows.map((row, index) => ({
          key: row.month,
          label: monthName(row.month, "short"),
          values: [row.moneyIn, row.moneyOut],
          accessibilityLabel: `${monthName(row.month, "long")}. ${MSG.moneyIn} ${money(months[index].money_in_cents)}, ${MSG.moneyOut} ${money(months[index].money_out_cents)}`,
        }))}
        height={HOME_CHART_HEIGHT}
        series={[
          { label: MSG.moneyIn, color: colors.chartPositive },
          { label: MSG.moneyOut, color: colors.chartNegative },
        ]}
        testID="cash-flow-chart"
      />
    </HomeCard>
  );
}
