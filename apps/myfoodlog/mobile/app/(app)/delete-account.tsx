import { DeleteAccountScreen } from "@platform/mobile";
import { Stack } from "expo-router";
import { DELETE_ACCOUNT_COPY } from "../../src/constants/deleteAccount";
import { MORE_TAB } from "../../src/constants/tabs";
import { useOutbox } from "../../src/features/outbox/useOutbox";
import { clearNudgeForSignOut } from "../../src/services/nudge/nudgeService";
import { deleteAccountWarning } from "../../src/utils/deleteAccountWarning";

export default function DeleteAccountRoute() {
  const { rows, isStoreUnavailable, isOnline, clearAccount } = useOutbox();
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: DELETE_ACCOUNT_COPY.title, headerBackTitle: MORE_TAB.title }} />
      <DeleteAccountScreen isOffline={!isOnline} onLeaving={async () => {
          await clearNudgeForSignOut();
          await clearAccount();
        }} warning={deleteAccountWarning(isStoreUnavailable, rows.length)} />
    </>
  );
}
