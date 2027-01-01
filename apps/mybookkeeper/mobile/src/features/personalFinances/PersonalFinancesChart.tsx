import { PERSONAL_FINANCES_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/personalFinancesMessages";
import type { PersonalFinances } from "@mybookkeeper/api-client/types/personal-finances/personal-finances";
import { axisMoney } from "@mybookkeeper/api-client/utils/axisMoney";
import { formatMonthShort } from "@mybookkeeper/api-client/utils/monthText";
import { personalFinancesChartRows } from "@mybookkeeper/api-client/utils/personalFinancesChartRows";
import { GroupedBarChart, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text } from "react-native";
import { HOME_CHART_HEIGHT } from "../../constants/home";
import { PERSONAL_FINANCES_CHART_MONTHS, PERSONAL_FINANCES_SCREEN_MESSAGES as MESSAGES } from "../../constants/personalFinances";
import { monthName } from "../../lib/localDate";
import HomeCard from "../home/HomeCard";
import { spokenBalance } from "../money/moneySpeech";
import PersonalFinancesMonthDetail from "./PersonalFinancesMonthDetail";

interface PersonalFinancesChartProps {
  finances: PersonalFinances;
}

/**
 * Income beside expenses for each month, from the existing grouped bars. Tapping a month shows its figures under the chart
 * (the website's tooltip); the pick belongs to this range, so the screen gives each range its own chart. A month's spoken
 * label also gives its loan part and net.
 */
export default function PersonalFinancesChart({ finances }: PersonalFinancesChartProps) {
  const { colors, fontSize } = useTheme();
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const all = finances.months;
  const months = all.slice(-PERSONAL_FINANCES_CHART_MONTHS);
  const first = months[0];
  const last = months[months.length - 1];
  if (!first || !last) return null;
  const rows = personalFinancesChartRows(months);
  const spoken = (cents: number) => spokenBalance(cents, finances.currency);
  // "Jan" alone is ambiguous once the bars cover two years.
  const spansYears = first.month.slice(0, 4) !== last.month.slice(0, 4);
  const selected = months.find((month) => month.month === selectedMonth) ?? null;

  return (
    <HomeCard testID="personal-finances-chart-card" title={MSG.chartTitle}>
      <GroupedBarChart
        accessibilityLabel={MESSAGES.chartSummary(monthName(first.month, "long"), monthName(last.month, "long"))}
        formatValue={axisMoney}
        groups={rows.map((row, index) => {
          const month = months[index];
          return {
            key: row.month,
            label: spansYears ? formatMonthShort(row.month) : monthName(row.month, "short"),
            values: [row.income, month.expenses_cents / 100],
            accessibilityLabel: MESSAGES.monthSpoken(monthName(row.month, "long"), {
              income: spoken(month.income_cents),
              expenses: spoken(month.expenses_cents),
              loans: month.mortgages_loans_cents > 0 ? spoken(month.mortgages_loans_cents) : null,
              net: spoken(month.net_cents),
            }),
            isSelected: row.month === selected?.month,
            onPress: () => setSelectedMonth((was) => (was === row.month ? null : row.month)),
          };
        })}
        height={HOME_CHART_HEIGHT}
        series={[
          { label: MSG.income, color: colors.chartPositive },
          { label: MSG.totalExpenses, color: colors.chartNegative },
        ]}
        testID="personal-finances-chart"
      />
      {selected ? (
        <PersonalFinancesMonthDetail currency={finances.currency} month={selected} />
      ) : (
        <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }} testID="personal-finances-month-hint">{MESSAGES.monthHint}</Text>
      )}
      {all.length > months.length ? (
        <Text style={{ color: colors.mutedForeground, fontSize: fontSize.xs }} testID="personal-finances-chart-capped">{MESSAGES.chartCapped(months.length, all.length)}</Text>
      ) : null}
    </HomeCard>
  );
}
