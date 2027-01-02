import { DeleteAccountScreen } from "@platform/mobile";
import { Stack } from "expo-router";
import { DELETE_ACCOUNT_COPY } from "../../src/constants/deleteAccount";
import { MORE_TAB } from "../../src/constants/tabs";
import { useOutbox } from "../../src/features/outbox/useOutbox";
import { clearReminderThenAccount } from "../../src/utils/clearReminderThenAccount";
import { deleteAccountWarning } from "../../src/utils/deleteAccountWarning";

export default function DeleteAccountRoute() {
  const { rows, isStoreUnavailable, isOnline, clearAccount } = useOutbox();

  function leaveAccount(): Promise<void> {
    return clearReminderThenAccount(clearAccount);
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: DELETE_ACCOUNT_COPY.title, headerBackTitle: MORE_TAB.title }} />
      <DeleteAccountScreen isOffline={!isOnline} onLeaving={leaveAccount} warning={deleteAccountWarning(isStoreUnavailable, rows.length)} />
    </>
  );
}
