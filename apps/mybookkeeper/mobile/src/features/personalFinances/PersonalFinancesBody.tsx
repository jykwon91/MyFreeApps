import { PERSONAL_FINANCES_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/personalFinancesMessages";
import type { PersonalFinances } from "@mybookkeeper/api-client/types/personal-finances/personal-finances";
import { formatAccountBalance } from "@mybookkeeper/api-client/utils/financialAccountFormat";
import { EmptyState, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { PERSONAL_FINANCES_SCREEN_MESSAGES as MESSAGES } from "../../constants/personalFinances";
import HomeCard from "../home/HomeCard";
import { spokenBalance } from "../money/moneySpeech";
import MoneyRow from "../money/MoneyRow";
import CashBasisNote from "../moneyViews/CashBasisNote";
import PersonalFinancesCategories from "./PersonalFinancesCategories";
import PersonalFinancesChart from "./PersonalFinancesChart";
import PersonalFinancesIncomeSplit from "./PersonalFinancesIncomeSplit";
import PersonalFinancesNoBank from "./PersonalFinancesNoBank";
import PersonalFinancesOneOffs from "./PersonalFinancesOneOffs";
import PersonalFinancesSeeCashFlow from "./PersonalFinancesSeeCashFlow";

interface PersonalFinancesBodyProps {
  finances: PersonalFinances;
  /** Whether the range asked for is all of the bank history, which changes what an empty range suggests. */
  isAllTime: boolean;
}

/** With no bank there is nothing to count; otherwise the totals, then the chart and the breakdowns. */
export default function PersonalFinancesBody({ finances, isAllTime }: PersonalFinancesBodyProps) {
  const { spacing } = useTheme();
  if (finances.bank_history_start === null) return <PersonalFinancesNoBank />;

  const { totals, average, currency } = finances;
  const isEmpty = totals.income_cents === 0 && totals.expenses_cents === 0;
  const shown = (cents: number) => formatAccountBalance(cents, currency);
  const spoken = (cents: number) => spokenBalance(cents, currency);
  const hasOneOffs = average.typical_net_cents !== average.net_cents;

  return (
    <View style={{ gap: spacing.lg }} testID="personal-finances-body">
      <CashBasisNote bankHistoryStart={finances.bank_history_start} />
      <HomeCard testID="personal-finances-totals" title={MESSAGES.totalsTitle}>
        <MoneyRow cents={totals.income_cents} currency={currency} label={MSG.totalIncome} testID="personal-finances-income" />
        <MoneyRow
          cents={totals.expenses_cents}
          currency={currency}
          hint={totals.mortgages_loans_cents > 0 ? { shown: MSG.ofWhichLoans(shown(totals.mortgages_loans_cents)), spoken: MSG.ofWhichLoans(spoken(totals.mortgages_loans_cents)) } : undefined}
          label={MSG.totalExpenses}
          testID="personal-finances-expenses"
        />
        <MoneyRow cents={totals.net_cents} currency={currency} isEmphasised label={MSG.net} testID="personal-finances-net" />
        <MoneyRow
          cents={average.net_cents}
          currency={currency}
          hint={hasOneOffs ? { shown: MSG.typicalMonth(shown(average.typical_net_cents)), spoken: MSG.typicalMonth(spoken(average.typical_net_cents)) } : { shown: MSG.averageAcross(average.months), spoken: MSG.averageAcross(average.months) }}
          label={MSG.monthlyAverage}
          testID="personal-finances-average"
        />
      </HomeCard>
      {isEmpty ? <EmptyState body={MESSAGES.emptyBody(isAllTime)} heading={MSG.empty} /> : <PersonalFinancesChart finances={finances} key={`${finances.start}:${finances.end}`} />}
      <PersonalFinancesIncomeSplit finances={finances} />
      <PersonalFinancesCategories finances={finances} />
      <PersonalFinancesOneOffs finances={finances} />
      <PersonalFinancesSeeCashFlow />
    </View>
  );
}
