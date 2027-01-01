import { PERSONAL_FINANCES_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/personalFinancesMessages";
import type { PersonalFinances } from "@mybookkeeper/api-client/types/personal-finances/personal-finances";
import { formatAccountBalance } from "@mybookkeeper/api-client/utils/financialAccountFormat";
import type { MoneyHint } from "../../types/MoneyHint";
import HomeCard from "../home/HomeCard";
import { spokenBalance } from "../money/moneySpeech";
import PersonalFinancesShareRow from "./PersonalFinancesShareRow";

interface PersonalFinancesIncomeSplitProps {
  finances: PersonalFinances;
}

/** Salary, rent, one-offs and everything else, each as its share of income; under rent, what the rentals netted after their costs. */
export default function PersonalFinancesIncomeSplit({ finances }: PersonalFinancesIncomeSplitProps) {
  const { income_split: split, currency } = finances;
  const rentalNet: MoneyHint & { isNegative: boolean } = {
    shown: MSG.rentalNet(formatAccountBalance(split.rental_net_cents, currency), formatAccountBalance(split.rental_costs_cents, currency)),
    spoken: MSG.rentalNet(spokenBalance(split.rental_net_cents, currency), spokenBalance(split.rental_costs_cents, currency)),
    isNegative: split.rental_net_cents < 0,
  };
  const parts = [
    { key: "salary", label: MSG.salary, cents: split.salary_cents },
    { key: "rental", label: MSG.rental, cents: split.rental_cents, detail: rentalNet },
    { key: "one-off", label: MSG.oneOffIncome, cents: split.one_off_cents },
    { key: "other", label: MSG.otherIncome, cents: split.other_cents },
  ];
  return (
    <HomeCard testID="personal-finances-income-split" title={MSG.incomeTitle}>
      {parts.map((part) => (
        <PersonalFinancesShareRow
          key={part.key}
          cents={part.cents}
          currency={currency}
          detail={part.detail}
          label={part.label}
          testID={`personal-finances-income-${part.key}`}
          wholeCents={finances.totals.income_cents}
        />
      ))}
    </HomeCard>
  );
}
