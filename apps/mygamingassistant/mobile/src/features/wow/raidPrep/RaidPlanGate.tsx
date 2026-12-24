import { RAID_PREP_COPY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepCopy";
import type { PreBisPlanState } from "@mygamingassistant/api-client/wow/hooks/usePreBisPlan";
import type { PreBisPlan } from "@mygamingassistant/api-client/wow/types/preBis/preBisPlan";
import { LoadingRegion, SectionError, Skeleton, useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { RAID_PREP_MESSAGES, RAID_PREP_TEST_IDS } from "../../../constants/wowRaidPrep";

interface RaidPlanGateProps {
  state: PreBisPlanState;
  children: (plan: PreBisPlan) => ReactNode;
  /** What it says when the plan can't be made, where the stage's own words fit better than the gear plan's. */
  errorMessage?: string;
  /** What stands in while it loads, where the stage's own shape fits better than the card of bars. */
  loadingView?: ReactNode;
}

/** A stage that needs the pre-raid plan: an outline while it loads, a way to try again if it doesn't, the stage's contents once it has. */
export default function RaidPlanGate({ state, children, errorMessage = RAID_PREP_COPY.planError, loadingView }: RaidPlanGateProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  if (state.status === "error") {
    return <SectionError isRetrying={state.retrying} message={errorMessage} onRetry={state.retry} retryingLabel={RAID_PREP_MESSAGES.retrying} retryLabel={RAID_PREP_MESSAGES.retry} />;
  }
  if (state.status === "loading") {
    if (loadingView) return loadingView;
    return (
      <LoadingRegion label={RAID_PREP_MESSAGES.planLoading} style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={RAID_PREP_TEST_IDS.planSkeleton}>
        <Skeleton height={fontSize.lg} width="50%" />
        <Skeleton height={fontSize.md} width="90%" />
        <Skeleton height={fontSize.md} width="70%" />
      </LoadingRegion>
    );
  }
  return children(state.plan);
}
