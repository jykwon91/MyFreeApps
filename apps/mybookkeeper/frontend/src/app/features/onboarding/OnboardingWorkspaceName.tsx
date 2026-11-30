import { ONBOARDING_MESSAGES } from "@mybookkeeper/api-client/constants/onboarding";
import { useListOrganizationsQuery } from "@mybookkeeper/api-client/store/organizationsApi";
import { useActiveOrgId } from "@/shared/hooks/useCurrentOrg";

/** Which workspace the answers are for, when there's more than one it could be. */
export default function OnboardingWorkspaceName() {
  const { data: organizations = [] } = useListOrganizationsQuery();
  const activeOrgId = useActiveOrgId();
  const active = organizations.find((org) => org.id === activeOrgId);
  if (!active || organizations.length < 2) return null;
  return (
    <p className="text-sm font-medium mb-1" data-testid="onboarding-workspace-name">
      {ONBOARDING_MESSAGES.forWorkspace(active.name)}
    </p>
  );
}
