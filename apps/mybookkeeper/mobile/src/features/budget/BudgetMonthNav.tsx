import { BUDGET_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/budgetMessages";
import { formatMonthLong, shiftMonth } from "@mybookkeeper/api-client/utils/monthText";
import { LoadingButton, MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { BUDGET_SCREEN_MESSAGES as MESSAGES } from "../../constants/budget";
import CalendarMonthArrow from "../calendar/CalendarMonthArrow";

const MONTH_TITLE_MIN_WIDTH = 120;
/** At the largest text size a month name is wider than the room beside the arrows: it shrinks to fit on one line rather than break inside a word. */
const MONTH_TITLE_MIN_FONT_SCALE = 0.4;

interface BudgetMonthNavProps {
  /** "YYYY-MM" on screen. */
  month: string;
  /** "YYYY-MM" of today, so there is a way back to it. */
  currentMonth: string;
  onChange: (month: string) => void;
}

/** The month's name between previous and next arrows that say which month they go to, and a way back to this month. */
export default function BudgetMonthNav({ month, currentMonth, onChange }: BudgetMonthNavProps) {
  const { colors, spacing, fontSize } = useTheme();
  const previous = shiftMonth(month, -1);
  const next = shiftMonth(month, 1);

  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }} testID="budget-month-nav">
      <CalendarMonthArrow label={MESSAGES.previousMonth(formatMonthLong(previous))} onPress={() => onChange(previous)} symbol="‹" />
      <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: MONTH_TITLE_MIN_WIDTH, minHeight: MIN_TOUCH_TARGET, alignItems: "center", justifyContent: "center" }}>
        <Text accessibilityRole="header" adjustsFontSizeToFit minimumFontScale={MONTH_TITLE_MIN_FONT_SCALE} numberOfLines={1} style={{ flexShrink: 1, textAlign: "center", fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }} testID="budget-month-title">
          {formatMonthLong(month)}
        </Text>
      </View>
      <CalendarMonthArrow label={MESSAGES.nextMonth(formatMonthLong(next))} onPress={() => onChange(next)} symbol="›" />
      {month === currentMonth ? null : <LoadingButton onPress={() => onChange(currentMonth)} variant="ghost">{MSG.thisMonth}</LoadingButton>}
    </View>
  );
}
