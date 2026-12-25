import { formatAccountBalance } from "@mybookkeeper/api-client/utils/financialAccountFormat";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import FitMoney from "./FitMoney";
import { spokenBalance } from "./moneySpeech";

interface MoneyRowProps {
  label: string;
  cents: number;
  currency: string;
  /** The larger, bold figure a block ends on. */
  isEmphasised?: boolean;
  /** A line under the row: what is printed, and what a screen reader says (an amount in it spoken with "minus"). */
  hint?: { shown: string; spoken: string };
  testID?: string;
}

/** A name and an amount on one row; the amount shrinks to fit, and a screen reader hears them together with the minus sign in words. */
export default function MoneyRow({ label, cents, currency, isEmphasised = false, hint, testID }: MoneyRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View
      accessibilityLabel={`${label}, ${spokenBalance(cents, currency)}${hint ? `. ${hint.spoken}` : ""}`}
      accessible
      style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", columnGap: spacing.md }}
      testID={testID}
    >
      <Text style={{ flexShrink: 1, color: isEmphasised ? colors.foreground : colors.mutedForeground, fontSize: fontSize.sm, fontWeight: isEmphasised ? "600" : "400" }}>{label}</Text>
      <FitMoney style={{ color: colors.foreground, fontSize: isEmphasised ? fontSize.lg : fontSize.md, fontWeight: isEmphasised ? "700" : "600" }} testID={testID && `${testID}-amount`}>
        {formatAccountBalance(cents, currency)}
      </FitMoney>
      {hint ? <Text style={{ flexBasis: "100%", color: colors.mutedForeground, fontSize: fontSize.xs }}>{hint.shown}</Text> : null}
    </View>
  );
}
