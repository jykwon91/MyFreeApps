import { PERSONAL_FINANCES_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/personalFinancesMessages";
import type { PersonalFinances } from "@mybookkeeper/api-client/types/personal-finances/personal-finances";
import { axisMoney } from "@mybookkeeper/api-client/utils/axisMoney";
import { personalFinancesChartRows } from "@mybookkeeper/api-client/utils/personalFinancesChartRows";
import { GroupedBarChart, useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { HOME_CHART_HEIGHT } from "../../constants/home";
import { PERSONAL_FINANCES_CHART_MONTHS, PERSONAL_FINANCES_SCREEN_MESSAGES as MESSAGES } from "../../constants/personalFinances";
import { monthName } from "../../lib/localDate";
import HomeCard from "../home/HomeCard";
import { spokenBalance } from "../money/moneySpeech";

interface PersonalFinancesChartProps {
  finances: PersonalFinances;
}

/** Income beside expenses for each month, from the existing grouped bars; the mortgage and loan part and the net are in each month's spoken label. */
export default function PersonalFinancesChart({ finances }: PersonalFinancesChartProps) {
  const { colors, fontSize } = useTheme();
  const all = finances.months;
  const months = all.slice(-PERSONAL_FINANCES_CHART_MONTHS);
  const first = months[0];
  const last = months[months.length - 1];
  if (!first || !last) return null;
  const rows = personalFinancesChartRows(months);
  const money = (cents: number) => spokenBalance(cents, finances.currency);

  return (
    <HomeCard testID="personal-finances-chart-card" title={MSG.chartTitle}>
      <GroupedBarChart
        accessibilityLabel={MESSAGES.chartSummary(monthName(first.month, "long"), monthName(last.month, "long"))}
        formatValue={axisMoney}
        groups={rows.map((row, index) => ({
          key: row.month,
          label: monthName(row.month, "short"),
          values: [row.income, row.spending + row.mortgagesLoans],
          accessibilityLabel: `${monthName(row.month, "long")}. ${MSG.income} ${money(months[index].income_cents)}, ${MSG.totalExpenses} ${money(months[index].expenses_cents)}, ${MSG.mortgagesLoans} ${money(months[index].mortgages_loans_cents)} of it, ${MSG.net} ${money(months[index].net_cents)}`,
        }))}
        height={HOME_CHART_HEIGHT}
        series={[
          { label: MSG.income, color: colors.chartPositive },
          { label: MSG.totalExpenses, color: colors.chartNegative },
        ]}
        testID="personal-finances-chart"
      />
      {all.length > months.length ? (
        <Text style={{ color: colors.mutedForeground, fontSize: fontSize.xs }} testID="personal-finances-chart-capped">{MESSAGES.chartCapped(months.length, all.length)}</Text>
      ) : null}
    </HomeCard>
  );
}
