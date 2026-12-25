import { PERSONAL_FINANCES_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/personalFinancesMessages";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { router } from "expo-router";
import { Pressable, Text } from "react-native";
import { PERSONAL_FINANCES_ROUTES, PERSONAL_FINANCES_SCREEN_MESSAGES as MESSAGES } from "../../constants/personalFinances";

/** The month-by-month, per-account view, which is its own screen in the app. */
export default function PersonalFinancesSeeCashFlow() {
  const { colors, fontSize } = useTheme();
  return (
    <Pressable
      accessibilityHint={MESSAGES.seeCashFlowHint}
      accessibilityLabel={MSG.seeCashFlow}
      accessibilityRole="link"
      onPress={() => router.push(PERSONAL_FINANCES_ROUTES.cashFlow)}
      style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center" }}
      testID="personal-finances-see-cash-flow"
    >
      <Text style={{ color: colors.primary, fontSize: fontSize.md, fontWeight: "600" }}>{MSG.seeCashFlow}</Text>
    </Pressable>
  );
}
