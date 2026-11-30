import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check } from "lucide-react";
import { Button, MENU_ITEM_FOCUS_CLASS, showSuccess } from "@platform/ui";
import { ROLE_LABELS } from "@mybookkeeper/api-client/constants/orgRoles";
import { useListOrganizationsQuery } from "@mybookkeeper/api-client/store/organizationsApi";
import type { AppDispatch } from "@/shared/store";
import { switchOrg } from "@/shared/store/organizationSlice";
import { useActiveOrgId } from "@/shared/hooks/useCurrentOrg";
import { logout } from "@/shared/lib/auth";
import { ONBOARDING_WAY_OUT_MESSAGES as MESSAGES, ONBOARDING_WAY_OUT_TEST_IDS as TEST_IDS } from "@/shared/lib/onboarding-way-out";

export interface OnboardingWayOutProps {
  /** While the answers save, so they can't land in a workspace switched to mid-save. */
  disabled: boolean;
}

/**
 * Ways out of the tax questions, which are shown without the app's sidebar: another workspace, when
 * there is one, and sign out. A switch goes to the app, which sends them back here only when the
 * workspace switched to is also unanswered and theirs to answer.
 */
export default function OnboardingWayOut({ disabled }: OnboardingWayOutProps) {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const { data: organizations = [] } = useListOrganizationsQuery();
  const activeOrgId = useActiveOrgId();

  function handleSwitch(orgId: string) {
    const chosen = organizations.find((org) => org.id === orgId);
    if (!chosen || chosen.id === activeOrgId) return;
    dispatch(switchOrg(chosen.id));
    showSuccess(MESSAGES.switched(chosen.name));
    navigate("/", { replace: true });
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
              {organizations.map((org) => (
                <DropdownMenu.Item
                  key={org.id}
                  className={`flex items-center gap-2 px-3 py-2 min-h-[44px] text-sm rounded-md cursor-pointer ${MENU_ITEM_FOCUS_CLASS}`}
                  onSelect={() => handleSwitch(org.id)}
                >
                  <span className="flex-1 truncate">{org.name}</span>
                  <span className="text-xs text-muted-foreground">{ROLE_LABELS[org.org_role]}</span>
                  {org.id === activeOrgId ? <Check size={14} aria-hidden="true" className="text-primary shrink-0" /> : null}
                </DropdownMenu.Item>
              ))}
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
