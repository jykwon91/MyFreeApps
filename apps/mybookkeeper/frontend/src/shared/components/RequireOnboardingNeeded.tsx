import { Navigate } from "react-router-dom";
import { useListOrganizationsQuery } from "@mybookkeeper/api-client/store/organizationsApi";
import { useGetTaxProfileQuery } from "@mybookkeeper/api-client/store/taxProfileApi";
import { awaitingOnboardingCheck } from "@mybookkeeper/api-client/utils/awaitingOnboardingCheck";
import { canCompleteOnboarding } from "@mybookkeeper/api-client/utils/canCompleteOnboarding";
import { needsOnboarding } from "@mybookkeeper/api-client/utils/needsOnboarding";
import { useActiveOrgId } from "@/shared/hooks/useCurrentOrg";
import OnboardingSkeleton from "@/app/features/onboarding/OnboardingSkeleton";
import type { RequireOnboardingNeededProps } from "@/shared/types/onboarding/require-onboarding-needed-props";

/**
 * /onboarding only for whom RequireOrg would send there: an owner or admin of a workspace that hasn't answered
 * the questions. Anyone else goes to the app, so a finished workspace's answers can't be overwritten by typing the
 * address, and a member or viewer never reaches a form the server refuses them. RequireOrg handles a workspace
 * list or profile that can't load.
 */
export default function RequireOnboardingNeeded({ children }: RequireOnboardingNeededProps) {
  const { data: organizations, error: organizationsError } = useListOrganizationsQuery();
  const activeOrgId = useActiveOrgId();
  const role = organizations?.find((org) => org.id === activeOrgId)?.org_role ?? null;
  const { data: profile, error: profileError } = useGetTaxProfileQuery(undefined, { skip: !canCompleteOnboarding(role) });

  if (!organizations && !organizationsError) return <OnboardingSkeleton />;
  if (needsOnboarding(profile, role)) return <>{children}</>;
  if (awaitingOnboardingCheck(profile, role, profileError !== undefined)) return <OnboardingSkeleton />;
  return <Navigate to="/" replace />;
}
