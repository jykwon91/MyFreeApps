import { AppVersion, askChoice, LoadingButton, useSignOutThisPhone, useTheme, useToast } from "@platform/mobile";
import { useState } from "react";
import { ScrollView } from "react-native";
import { MORE_COPY } from "../../constants/more";
import { TEST_IDS } from "../../constants/testIds";
import { OUTBOX_COPY } from "../../constants/outbox";
import { useDeferredDelete } from "../../hooks/useDeferredDelete";
import { useOutbox } from "../outbox/useOutbox";

/**
 * The third tab: sign out (after a confirm), and which version this is. A
 * delete still waiting on its Undo is sent first, while the session can. With
 * notes still on the phone, the confirm says how many will be lost; signing
 * out anyway clears them, so the next account never sends them.
 */
export default function MoreScreen() {
  const { colors, spacing } = useTheme();
  const { showToast } = useToast();
  const { flush } = useDeferredDelete();
  const { entries: unsynced, clearAccount } = useOutbox();
  const signOutThisPhone = useSignOutThisPhone(({ message, variant }) => showToast(message, variant));
  const [isSigningOut, setIsSigningOut] = useState(false);

  async function signOut(): Promise<void> {
    setIsSigningOut(true);
    try {
      await flush();
      try {
        await clearAccount();
      } catch {
        // Signed out with them still there, the next account could find them: stay signed in, notes intact.
        showToast(OUTBOX_COPY.signOutFailed, "error");
        return;
      }
      await signOutThisPhone();
    } finally {
      setIsSigningOut(false);
    }
  }

  function confirmSignOut(): void {
    const body = unsynced.length === 0 ? MORE_COPY.confirmBody : OUTBOX_COPY.signOutWaiting(unsynced.length);
    askChoice(MORE_COPY.confirmTitle, body, [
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
