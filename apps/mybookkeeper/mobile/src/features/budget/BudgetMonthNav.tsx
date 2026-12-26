import { BUDGET_FIRST_MONTH, BUDGET_LAST_MONTH } from "@mybookkeeper/api-client/constants/budget";
import { BUDGET_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/budgetMessages";
import { formatMonthLong, shiftMonth } from "@mybookkeeper/api-client/utils/monthText";
import { LoadingButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { BUDGET_SCREEN_MESSAGES as MESSAGES } from "../../constants/budget";
import CalendarMonthArrow from "../calendar/CalendarMonthArrow";

interface BudgetMonthNavProps {
  /** "YYYY-MM" on screen. */
  month: string;
  /** "YYYY-MM" of today, so there is a way back to it. */
  currentMonth: string;
  onChange: (month: string) => void;
}

/** The month's name on its own line, wrapping at large text, over previous and next arrows on one row that say which month they go to, and a way back to this month on its own line. */
export default function BudgetMonthNav({ month, currentMonth, onChange }: BudgetMonthNavProps) {
  const { colors, spacing, fontSize } = useTheme();
  const previous = shiftMonth(month, -1);
  const next = shiftMonth(month, 1);

  return (
    <View style={{ gap: spacing.xs }} testID="budget-month-nav">
      <Text accessibilityRole="header" style={{ textAlign: "center", fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }} testID="budget-month-title">
        {formatMonthLong(month)}
      </Text>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }} testID="budget-month-arrows">
        <CalendarMonthArrow isDisabled={previous < BUDGET_FIRST_MONTH} label={MESSAGES.previousMonth(formatMonthLong(previous))} onPress={() => onChange(previous)} symbol="‹" />
        <CalendarMonthArrow isDisabled={next > BUDGET_LAST_MONTH} label={MESSAGES.nextMonth(formatMonthLong(next))} onPress={() => onChange(next)} symbol="›" />
      </View>
      {month === currentMonth ? null : <LoadingButton onPress={() => onChange(currentMonth)} variant="ghost">{MSG.thisMonth}</LoadingButton>}
    </View>
  );
}
