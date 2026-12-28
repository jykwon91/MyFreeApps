import { AppVersion, LoadingButton, useSession, useTheme } from "@platform/mobile";
import { ScrollView } from "react-native";
import { MORE_COPY } from "../../constants/more";
import { TEST_IDS } from "../../constants/testIds";

/** The third tab: sign out, and which version this is. */
export default function MoreScreen() {
  const { colors, spacing } = useTheme();
  const { session } = useSession();

  async function signOut(): Promise<void> {
    await session.signOut();
  }

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }} style={{ backgroundColor: colors.background }}>
      <LoadingButton loadingText={MORE_COPY.signingOut} onPress={signOut} testID={TEST_IDS.signOut} variant="secondary">
        {MORE_COPY.signOut}
      </LoadingButton>
      <AppVersion />
    </ScrollView>
  );
}
