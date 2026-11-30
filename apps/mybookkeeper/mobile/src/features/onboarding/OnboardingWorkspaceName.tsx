import { ONBOARDING_MESSAGES } from "@mybookkeeper/api-client/constants/onboarding";
import { useListOrganizationsQuery } from "@mybookkeeper/api-client/store/organizationsApi";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { ONBOARDING_TEST_IDS } from "../../constants/onboarding";
import { useActiveWorkspace } from "../workspace/useActiveWorkspace";

/** Which workspace the answers are for, when there's more than one it could be. */
export default function OnboardingWorkspaceName() {
  const { colors, fontSize } = useTheme();
  const { data: workspaces = [] } = useListOrganizationsQuery();
  const active = useActiveWorkspace();
  if (!active || workspaces.length < 2) return null;
  return (
    <Text style={{ color: colors.foreground, fontSize: fontSize.sm, fontWeight: "600" }} testID={ONBOARDING_TEST_IDS.workspaceName}>
      {ONBOARDING_MESSAGES.forWorkspace(active.name)}
    </Text>
  );
}
