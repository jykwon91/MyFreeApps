import { formatAccountBalance } from "@mybookkeeper/api-client/utils/financialAccountFormat";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import FitMoney from "./FitMoney";
import type { MoneyHint } from "../../types/MoneyHint";
import { moneyRowLabel } from "./moneyRowLabel";

interface MoneyRowProps {
  label: string;
  cents: number;
  currency: string;
  /** The larger, bold figure a block ends on. */
  isEmphasised?: boolean;
  /** The name in the main text colour and size, for rows where the name is what is read first. */
  isLabelStrong?: boolean;
  /** A line under the row, read after the amount. */
  hint?: MoneyHint;
  testID?: string;
}

/** A name and an amount on one row; the amount shrinks to fit, and a screen reader hears them together with the minus sign in words. */
export default function MoneyRow({ label, cents, currency, isEmphasised = false, isLabelStrong = false, hint, testID }: MoneyRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View
      accessibilityLabel={moneyRowLabel(label, cents, currency, hint)}
      accessible
      style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", columnGap: spacing.md }}
      testID={testID}
    >
      <Text style={{ flexShrink: 1, color: isEmphasised || isLabelStrong ? colors.foreground : colors.mutedForeground, fontSize: isLabelStrong ? fontSize.md : fontSize.sm, fontWeight: isEmphasised ? "600" : isLabelStrong ? "500" : "400" }}>{label}</Text>
      <FitMoney style={{ color: colors.foreground, fontSize: isEmphasised ? fontSize.lg : fontSize.md, fontWeight: isEmphasised ? "700" : "600" }} testID={testID && `${testID}-amount`}>
        {formatAccountBalance(cents, currency)}
      </FitMoney>
      {hint ? <Text style={{ flexBasis: "100%", color: colors.mutedForeground, fontSize: fontSize.xs }}>{hint.shown}</Text> : null}
    </View>
  );
}
