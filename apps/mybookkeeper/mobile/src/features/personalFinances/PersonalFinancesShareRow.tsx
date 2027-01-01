import { formatAccountBalance } from "@mybookkeeper/api-client/utils/financialAccountFormat";
import { progressPercent } from "@mybookkeeper/api-client/utils/progressPercent";
import { ProgressBar, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PERSONAL_FINANCES_SCREEN_MESSAGES as MESSAGES } from "../../constants/personalFinances";
import type { MoneyHint } from "../../types/MoneyHint";
import FitMoney from "../money/FitMoney";
import { spokenBalance } from "../money/moneySpeech";

interface PersonalFinancesShareRowProps {
  label: string;
  cents: number;
  currency: string;
  /** What the whole is: the share is this row's part of it. */
  wholeCents: number;
  /** A line under the bar, e.g. what the rentals netted. Its own words are read after the share. */
  detail?: MoneyHint & { isNegative: boolean };
  testID: string;
}

/** A labelled amount with a bar showing its share of the whole, as a number too. */
export default function PersonalFinancesShareRow({ label, cents, currency, wholeCents, detail, testID }: PersonalFinancesShareRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const percent = progressPercent(cents, wholeCents);
  const spoken = MESSAGES.shareSpoken(label, spokenBalance(cents, currency), percent);
  return (
    <View accessibilityLabel={detail ? `${spoken}. ${detail.spoken}` : spoken} accessible style={{ gap: spacing.xs }} testID={testID}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: spacing.md }}>
        <Text style={{ flexShrink: 1, color: colors.foreground, fontSize: fontSize.md, fontWeight: "600" }}>{label}</Text>
        <FitMoney style={{ color: colors.foreground, fontSize: fontSize.md, fontWeight: "600" }} testID={`${testID}-amount`}>{formatAccountBalance(cents, currency)}</FitMoney>
      </View>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <ProgressBar accessibilityLabel={MESSAGES.shareBar(label)} completed={percent} total={100} valueText={MESSAGES.share(percent)} />
      </View>
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.xs }}>{MESSAGES.share(percent)}</Text>
      {detail ? (
        <Text style={{ color: detail.isNegative ? colors.destructiveText : colors.mutedForeground, fontSize: fontSize.xs }} testID={`${testID}-detail`}>{detail.shown}</Text>
      ) : null}
    </View>
  );
}
