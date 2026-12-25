import { PERSONAL_FINANCES_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/personalFinancesMessages";
import type { PersonalFinances } from "@mybookkeeper/api-client/types/personal-finances/personal-finances";
import { formatAccountBalance, formatAccountDate } from "@mybookkeeper/api-client/utils/financialAccountFormat";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PERSONAL_FINANCES_SCREEN_MESSAGES as MESSAGES } from "../../constants/personalFinances";
import HomeCard from "../home/HomeCard";
import FitMoney from "../money/FitMoney";
import { spokenBalance, spokenDay } from "../money/moneySpeech";

interface PersonalFinancesOneOffsProps {
  finances: PersonalFinances;
}

/** Large payments in that didn't recur: in the totals, out of the typical month. Hidden when there are none. */
export default function PersonalFinancesOneOffs({ finances }: PersonalFinancesOneOffsProps) {
  const { colors, spacing, fontSize } = useTheme();
  if (finances.one_offs.length === 0) return null;
  return (
    <HomeCard testID="personal-finances-one-offs" title={MSG.oneOffsTitle}>
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{MSG.oneOffsHelp}</Text>
      {finances.one_offs.map((oneOff) => (
        <View
          key={oneOff.transaction_id}
          accessibilityLabel={MESSAGES.oneOffSpoken(oneOff.payee, spokenDay(oneOff.date), spokenBalance(oneOff.amount_cents, finances.currency))}
          accessible
          style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", columnGap: spacing.md }}
          testID="personal-finances-one-off"
        >
          <View style={{ flexShrink: 1 }}>
            <Text style={{ color: colors.foreground, fontSize: fontSize.md, fontWeight: "600" }}>{oneOff.payee}</Text>
            <Text style={{ color: colors.mutedForeground, fontSize: fontSize.xs }}>{formatAccountDate(oneOff.date)}</Text>
          </View>
          <FitMoney style={{ color: colors.foreground, fontSize: fontSize.md, fontWeight: "600" }}>{formatAccountBalance(oneOff.amount_cents, finances.currency)}</FitMoney>
        </View>
      ))}
    </HomeCard>
  );
}
