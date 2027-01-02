import { TOAST_CLEARANCE, ToastProvider, useStackScreenOptions } from "@platform/mobile";
import { Stack } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import NudgeOpener from "../../src/features/nudge/NudgeOpener";
import OutboxProvider from "../../src/features/outbox/OutboxProvider";

export default function AppLayout() {
  const stackOptions = useStackScreenOptions();
  const insets = useSafeAreaInsets();
  return (
    <ToastProvider bottomOffset={insets.bottom + TOAST_CLEARANCE}>
      <OutboxProvider>
        <NudgeOpener />
        <Stack screenOptions={{ ...stackOptions, headerShown: false }} />
      </OutboxProvider>
    </ToastProvider>
  );
}
