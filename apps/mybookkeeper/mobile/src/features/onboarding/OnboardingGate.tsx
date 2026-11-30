import { ONBOARDING_MESSAGES } from "@mybookkeeper/api-client/constants/onboarding";
import { useGetTaxProfileQuery } from "@mybookkeeper/api-client/store/taxProfileApi";
import { awaitingOnboardingCheck } from "@mybookkeeper/api-client/utils/awaitingOnboardingCheck";
import { canCompleteOnboarding } from "@mybookkeeper/api-client/utils/canCompleteOnboarding";
import { needsOnboarding } from "@mybookkeeper/api-client/utils/needsOnboarding";
import { useEffect, useMemo } from "react";
import { useSelector } from "react-redux";
import { ONBOARDING_TEST_IDS } from "../../constants/onboarding";
import type { RootState } from "../../lib/store";
import type { OnboardingGateProps } from "../../types/OnboardingGateProps";
import AppLoadingSkeleton from "../workspace/AppLoadingSkeleton";
import { useWorkspaceRole } from "../workspace/useWorkspaceRole";
import { isOnboardingRemembered, rememberOnboarding } from "./onboardedWorkspaces";
import OnboardingScreen from "./OnboardingScreen";

/**
 * The website's rule: an owner or admin whose workspace hasn't answered the first-time tax questions gets them in
 * place of the app until they do. Until the profile says, a skeleton shows, so the app never opens only to be
 * replaced; a profile that can't be read (offline, a server error) lets the app in. A workspace seen answered on
 * this phone opens at once next time, since answered never goes back. Switching workspace drops the cached
 * profile, so the gate decides again for the one switched to.
 */
export default function OnboardingGate({ children }: OnboardingGateProps) {
  const role = useWorkspaceRole();
  const workspaceId = useSelector((state: RootState) => state.workspace.activeId);
  // A workspace opened from this phone's memory means the server couldn't be reached, so the profile can't be read
  // either: the app opens now rather than after a second timeout, keeping capture usable offline.
  const isOffline = useSelector((state: RootState) => state.workspace.remembered !== null);
  const isRemembered = useMemo(() => workspaceId !== null && isOnboardingRemembered(workspaceId), [workspaceId]);
  const { data: profile, error } = useGetTaxProfileQuery(undefined, { skip: isRemembered || !canCompleteOnboarding(role) });
  const isAnswered = profile?.onboarding_completed === true;

  useEffect(() => {
    if (isAnswered && workspaceId && profile?.organization_id === workspaceId) rememberOnboarding(workspaceId);
  }, [isAnswered, workspaceId, profile?.organization_id]);

  if (isRemembered) return children;
  if (needsOnboarding(profile, role)) return <OnboardingScreen />;
  if (awaitingOnboardingCheck(profile, role, error !== undefined || isOffline)) {
    return <AppLoadingSkeleton label={ONBOARDING_MESSAGES.checking} testID={ONBOARDING_TEST_IDS.skeleton} />;
  }
  return children;
}
