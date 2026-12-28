import { SAVINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/savingsMessages";
import type { SavingsOverview } from "@mybookkeeper/api-client/types/savings/savings-overview";
import { savingsEmptyMessage } from "@mybookkeeper/api-client/utils/savingsView";
import { EmptyState, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { SAVINGS_SCREEN_MESSAGES as MESSAGES } from "../../constants/savings";
import SavingsIdeaList from "./SavingsIdeaList";
import SavingsOffState from "./SavingsOffState";
import SavingsResearchControls from "./SavingsResearchControls";
import SavingsRunBanner from "./SavingsRunBanner";
import SavingsSummaryCard from "./SavingsSummaryCard";

interface SavingsBodyProps {
  overview: SavingsOverview;
  /** Whether this member may start research, switch it or settle an idea; the server enforces it either way. */
  canWrite: boolean;
}

/** Research off: what turning it on sends. On: the total and dates, the run's news, the controls, then the ideas or why there are none. */
export default function SavingsBody({ overview, canWrite }: SavingsBodyProps) {
  const { colors, spacing, fontSize } = useTheme();
  if (!overview.research_enabled) return <SavingsOffState canWrite={canWrite} />;

  return (
    <View style={{ gap: spacing.lg }} testID="savings-body">
      <SavingsSummaryCard overview={overview} />
      <SavingsRunBanner overview={overview} />
      {canWrite ? <SavingsResearchControls overview={overview} /> : null}
      {overview.ideas.length === 0 ? (
        <EmptyState body={savingsEmptyMessage(overview, canWrite)} heading={MESSAGES.emptyHeading} />
      ) : (
        <SavingsIdeaList canWrite={canWrite} ideas={overview.ideas} />
      )}
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.xs }} testID="savings-disclaimer">
        {MSG.disclaimer}
      </Text>
    </View>
  );
}
