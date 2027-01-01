import type { SavingsOverview } from "@mybookkeeper/api-client/types/savings/savings-overview";
import { runsLeftText } from "@mybookkeeper/api-client/utils/savingsView";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import SavingsResearchNowButton from "./SavingsResearchNowButton";
import SavingsResearchToggleButton from "./SavingsResearchToggleButton";

interface SavingsResearchControlsProps {
  overview: SavingsOverview;
}

/** "Research now" with the runs left today, and the switch that turns daily research off. */
export default function SavingsResearchControls({ overview }: SavingsResearchControlsProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.sm }} testID="savings-controls">
      <SavingsResearchNowButton limitReached={overview.manual_runs_left === 0} runInProgress={overview.run_in_progress} />
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.xs }} testID="savings-runs-left">
        {runsLeftText(overview)}
      </Text>
      <SavingsResearchToggleButton turnOn={false} />
    </View>
  );
}
