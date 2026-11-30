import { useDispatch } from "react-redux";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Button, showSuccess } from "@platform/ui";
import { useListOrganizationsQuery } from "@mybookkeeper/api-client/store/organizationsApi";
import type { AppDispatch } from "@/shared/store";
import { switchOrg } from "@/shared/store/organizationSlice";
import { useActiveOrgId } from "@/shared/hooks/useCurrentOrg";
import { logout } from "@/shared/lib/auth";
import { ONBOARDING_WAY_OUT_MESSAGES as MESSAGES, ONBOARDING_WAY_OUT_TEST_IDS as TEST_IDS } from "@/shared/lib/onboarding-way-out";
import type { OnboardingWayOutProps } from "@/shared/types/onboarding/onboarding-way-out-props";
import OrgMenuItems from "@/app/features/organizations/OrgMenuItems";

/**
 * Ways out of the tax questions, which are shown without the app's sidebar: another workspace, when
 * there is one, and sign out. After a switch, RequireOnboardingNeeded decides again: the questions,
 * fresh, when that workspace is also unanswered and theirs to answer, otherwise the app.
 */
export default function OnboardingWayOut({ disabled }: OnboardingWayOutProps) {
  const dispatch = useDispatch<AppDispatch>();
  const { data: organizations = [] } = useListOrganizationsQuery();
  const activeOrgId = useActiveOrgId();

  function handleSwitch(orgId: string) {
    const chosen = organizations.find((org) => org.id === orgId);
    if (!chosen || chosen.id === activeOrgId) return;
    dispatch(switchOrg(chosen.id));
    showSuccess(MESSAGES.switched(chosen.name));
  }

  return (
    <div className="flex flex-wrap items-center justify-center gap-2 border-t px-6 py-3">
      {organizations.length > 1 ? (
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <Button variant="ghost" className="min-h-[44px]" disabled={disabled} data-testid={TEST_IDS.switchWorkspace}>
              {MESSAGES.switchWorkspace}
            </Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content className="z-50 min-w-[200px] bg-card border rounded-lg shadow-lg p-1" sideOffset={4} align="center">
              <OrgMenuItems organizations={organizations} activeOrgId={activeOrgId} onSelect={handleSwitch} />
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      ) : null}
      <Button variant="ghost" className="min-h-[44px]" disabled={disabled} onClick={logout} data-testid={TEST_IDS.signOut}>
        {MESSAGES.signOut}
      </Button>
    </div>
  );
}
