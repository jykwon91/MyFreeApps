import { SAVINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/savingsMessages";
import type { SavingsCardDetails } from "@mybookkeeper/api-client/types/savings/savings-card-details";
import { savingsCardTerms } from "@mybookkeeper/api-client/utils/savingsView";
import { LabelValueRow, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";

interface SavingsCardTermsProps {
  details: SavingsCardDetails;
}

/** A credit card offer's terms; any the research didn't find are left out. */
export default function SavingsCardTerms({ details }: SavingsCardTermsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const terms = savingsCardTerms(details);
  if (terms.length === 0) return null;
  return (
    <View style={{ gap: spacing.xs }} testID="savings-card-terms">
      <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: fontSize.sm, fontWeight: "600" }}>
        {MSG.cardTerms}
      </Text>
      {terms.map((term) => (
        <LabelValueRow key={term.label} label={term.label} labelSize="sm" value={term.value} valueSize="sm" valueWraps />
      ))}
    </View>
  );
}
