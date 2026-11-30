import { useGetTaxProfileQuery } from "@mybookkeeper/api-client/store/taxProfileApi";
import { canCompleteOnboarding } from "@mybookkeeper/api-client/utils/canCompleteOnboarding";
import { needsOnboarding } from "@mybookkeeper/api-client/utils/needsOnboarding";
import type { OnboardingGateProps } from "../../types/OnboardingGateProps";
import { useWorkspaceRole } from "../workspace/useWorkspaceRole";
import OnboardingScreen from "./OnboardingScreen";

/**
 * The website's rule: an owner or admin whose workspace hasn't answered the first-time tax questions gets them in
 * place of the app until they do. Saving them puts the finished profile in the cache, which lets the app in. Like the
 * website, the app isn't held up while the profile loads, nor when it can't, such as offline. Switching workspace from
 * the questions drops the cached profile, so the gate decides again for the one switched to.
 */
export default function OnboardingGate({ children }: OnboardingGateProps) {
  const role = useWorkspaceRole();
  const { data: profile } = useGetTaxProfileQuery(undefined, { skip: !canCompleteOnboarding(role) });
  if (needsOnboarding(profile, role)) return <OnboardingScreen showWayOut />;
  return children;
}
