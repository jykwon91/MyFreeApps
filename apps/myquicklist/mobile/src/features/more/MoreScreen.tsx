import { AppVersion, askChoice, LoadingButton, useSignOutThisPhone, useTheme, useToast } from "@platform/mobile";
import { useState } from "react";
import { ScrollView } from "react-native";
import { MORE_COPY } from "../../constants/more";
import { TEST_IDS } from "../../constants/testIds";
import { useDeferredDelete } from "../../hooks/useDeferredDelete";

/**
 * The third tab: sign out (after a confirm), and which version this is. A
 * delete still waiting on its Undo is sent first, while the session can.
 */
export default function MoreScreen() {
  const { colors, spacing } = useTheme();
  const { showToast } = useToast();
  const { flush } = useDeferredDelete();
  const signOutThisPhone = useSignOutThisPhone(({ message, variant }) => showToast(message, variant));
  const [isSigningOut, setIsSigningOut] = useState(false);

  async function signOut(): Promise<void> {
    setIsSigningOut(true);
    try {
      await flush();
      await signOutThisPhone();
    } finally {
      setIsSigningOut(false);
    }
  }

  function confirmSignOut(): void {
    askChoice(MORE_COPY.confirmTitle, MORE_COPY.confirmBody, [
      { text: MORE_COPY.cancel, style: "cancel" },
      { text: MORE_COPY.signOut, style: "destructive", onPress: () => void signOut() },
    ]);
  }

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }} style={{ backgroundColor: colors.background }}>
      <LoadingButton isLoading={isSigningOut} loadingText={MORE_COPY.signingOut} onPress={confirmSignOut} testID={TEST_IDS.signOut} variant="secondary">
        {MORE_COPY.signOut}
      </LoadingButton>
      <AppVersion />
    </ScrollView>
  );
}
