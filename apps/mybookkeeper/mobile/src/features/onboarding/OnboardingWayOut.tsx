import { useListOrganizationsQuery } from "@mybookkeeper/api-client/store/organizationsApi";
import type { OrgWithRole } from "@mybookkeeper/api-client/types/organization/OrgWithRole";
import { LoadingButton, useTheme } from "@platform/mobile";
import { useState } from "react";
import { View } from "react-native";
import { useDispatch } from "react-redux";
import { ONBOARDING_TEST_IDS } from "../../constants/onboarding";
import { WORKSPACE_MESSAGES } from "../../constants/workspace";
import type { AppDispatch } from "../../lib/store";
import type { OnboardingWayOutProps } from "../../types/OnboardingWayOutProps";
import SignOutButton from "../workspace/SignOutButton";
import { switchWorkspace } from "../workspace/switchWorkspace";
import WorkspaceSwitchSheet from "../workspace/WorkspaceSwitchSheet";

/**
 * Ways out of the gated questions, where More can't be reached: another workspace, when there is one, and sign out.
 * Switching only changes the workspace: the app's screens aren't mounted to go Home in, and the gate decides afresh.
 */
export default function OnboardingWayOut({ disabled }: OnboardingWayOutProps) {
  const { spacing } = useTheme();
  const dispatch = useDispatch<AppDispatch>();
  const { data: workspaces = [] } = useListOrganizationsQuery();
  const [isSwitching, setIsSwitching] = useState(false);
  const canSwitch = workspaces.length > 1;

  function switchTo(workspaceId: string, list: readonly OrgWithRole[]): void {
    dispatch(switchWorkspace(workspaceId, list));
  }

  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: spacing.sm }}>
      {canSwitch ? (
        <LoadingButton
          accessibilityHint={WORKSPACE_MESSAGES.switchHint}
          disabled={disabled}
          onPress={() => setIsSwitching(true)}
          testID={ONBOARDING_TEST_IDS.switchWorkspace}
          variant="ghost"
        >
          {WORKSPACE_MESSAGES.switchWorkspace}
        </LoadingButton>
      ) : null}
      <SignOutButton disabled={disabled} testID={ONBOARDING_TEST_IDS.signOut} />
      {canSwitch ? <WorkspaceSwitchSheet isOpen={isSwitching} onClose={() => setIsSwitching(false)} switchTo={switchTo} /> : null}
    </View>
  );
}
