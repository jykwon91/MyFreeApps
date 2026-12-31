import { AppVersion, askChoice, LoadingButton, useSignedInEmail, useSignOutThisPhone, useTheme, useToast } from "@platform/mobile";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, Text } from "react-native";
import { DELETE_ACCOUNT_COPY } from "../../constants/deleteAccount";
import { MORE_COPY } from "../../constants/more";
import { OUTBOX_COPY } from "../../constants/outbox";
import { TEST_IDS } from "../../constants/testIds";
import { useExportMyData } from "../../hooks/useExportMyData";
import { signOutConfirmBody } from "../../utils/signOutConfirmBody";
import { useOutbox } from "../outbox/useOutbox";

/**
 * The third tab: who's signed in, sign out (after a confirm), the data export, Delete account (its own screen), and which
 * version this is. With visits still on the phone, the confirm says how many items will be lost; signing out anyway
 * clears them. If the phone's store of visits won't open, the confirm says they couldn't be checked, and signing out is
 * still allowed.
 */
export default function MoreScreen() {
  const { colors, spacing, fontSize } = useTheme();
  const router = useRouter();
  const email = useSignedInEmail();
  const exportData = useExportMyData();
  const { showToast } = useToast();
  const { rows: unsynced, clearAccount, isStoreUnavailable } = useOutbox();
  const signOutThisPhone = useSignOutThisPhone(({ message, variant }) => showToast(message, variant));
  const [isSigningOut, setIsSigningOut] = useState(false);

  // `isUnchecked`: the confirm said the phone's visits couldn't be checked, and the user chose to sign out anyway.
  async function signOut(isUnchecked: boolean): Promise<void> {
    setIsSigningOut(true);
    try {
      try {
        await clearAccount();
      } catch {
        // They were counted and couldn't be cleared: stay signed in, visits intact.
        if (!isUnchecked) {
          showToast(OUTBOX_COPY.signOutFailed, "error");
          return;
        }
      }
      await signOutThisPhone();
    } finally {
      setIsSigningOut(false);
    }
  }

  function confirmSignOut(): void {
    const isUnchecked = isStoreUnavailable;
    askChoice(MORE_COPY.confirmTitle, signOutConfirmBody(isUnchecked, unsynced.length), [
      { text: MORE_COPY.cancel, style: "cancel" },
      { text: MORE_COPY.signOut, style: "destructive", onPress: () => void signOut(isUnchecked) },
    ]);
  }

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }} style={{ backgroundColor: colors.background }}>
      <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: fontSize.lg, fontWeight: "600" }}>
        {MORE_COPY.account}
      </Text>
      {email ? <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{MORE_COPY.signedInAs(email)}</Text> : null}
      <LoadingButton isLoading={isSigningOut} loadingText={MORE_COPY.signingOut} onPress={confirmSignOut} testID={TEST_IDS.signOut} variant="secondary">
        {MORE_COPY.signOut}
      </LoadingButton>
      <LoadingButton loadingText={MORE_COPY.exportingData} onPress={exportData} testID={TEST_IDS.exportData} variant="secondary">
        {MORE_COPY.exportData}
      </LoadingButton>
      <LoadingButton
        accessibilityHint={DELETE_ACCOUNT_COPY.hint}
        onPress={() => router.push("/delete-account")}
        testID={TEST_IDS.deleteAccount}
        variant="destructive"
      >
        {MORE_COPY.deleteAccount}
      </LoadingButton>
      <AppVersion />
    </ScrollView>
  );
}
