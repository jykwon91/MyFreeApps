import { PERSONAL_FINANCES_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/personalFinancesMessages";
import type { PersonalFinances } from "@mybookkeeper/api-client/types/personal-finances/personal-finances";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import HomeCard from "../home/HomeCard";
import PersonalFinancesShareRow from "./PersonalFinancesShareRow";

interface PersonalFinancesCategoriesProps {
  finances: PersonalFinances;
}

/** Expenses by heading, largest first, headed as Monthly expenses heads them. */
export default function PersonalFinancesCategories({ finances }: PersonalFinancesCategoriesProps) {
  const { colors, fontSize } = useTheme();
  return (
    <HomeCard testID="personal-finances-categories" title={MSG.categoriesTitle}>
      {finances.by_category.length === 0 ? (
        <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{MSG.categoriesEmpty}</Text>
      ) : (
        finances.by_category.map((category) => (
          <PersonalFinancesShareRow
            key={category.label}
            cents={category.cents}
            currency={finances.currency}
            label={category.label}
            testID="personal-finances-category"
            wholeCents={finances.totals.expenses_cents}
          />
        ))
      )}
    </HomeCard>
  );
}
