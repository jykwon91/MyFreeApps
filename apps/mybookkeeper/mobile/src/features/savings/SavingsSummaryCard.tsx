import type { SavingsOverview } from "@mybookkeeper/api-client/types/savings/savings-overview";
import { SAVINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/savingsMessages";
import { formatSavingsRange } from "@mybookkeeper/api-client/utils/savingsFormat";
import { lastResearchedText, nextResearchText } from "@mybookkeeper/api-client/utils/savingsView";
import { LabelValueRow, useTheme } from "@platform/mobile";
import { View } from "react-native";
import HomeCard from "../home/HomeCard";
import FitMoneyRange from "../money/FitMoneyRange";
import { spokenSavingsRange } from "./savingsSpeech";

interface SavingsSummaryCardProps {
  overview: SavingsOverview;
}

/** What the open ideas add up to a year, then when research last ran and runs next. */
export default function SavingsSummaryCard({ overview }: SavingsSummaryCardProps) {
  const { colors, fontSize } = useTheme();
  const low = overview.total_savings_low_cents;
  const high = overview.total_savings_high_cents;
  return (
    <HomeCard testID="savings-summary" title={MSG.totalLabel}>
      <View accessible accessibilityLabel={`${MSG.totalLabel}, ${spokenSavingsRange(low, high)}`}>
        <FitMoneyRange style={{ color: colors.foreground, fontSize: fontSize.xl, fontWeight: "700" }} testID="savings-total">
          {formatSavingsRange(low, high)}
        </FitMoneyRange>
      </View>
      <LabelValueRow label={MSG.lastResearched} labelSize="sm" value={lastResearchedText(overview)} valueSize="sm" valueWraps />
      <LabelValueRow label={MSG.nextResearch} labelSize="sm" value={nextResearchText(overview)} valueSize="sm" valueWraps />
    </HomeCard>
  );
}
