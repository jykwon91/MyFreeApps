import { TOAST_CLEARANCE, ToastProvider, useStackScreenOptions } from "@platform/mobile";
import { Stack } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ROOT_TAB_TITLE } from "../../src/constants/gameBoard";

// A cold deep link to a screen above the tabs still has the tabs underneath.
export const unstable_settings = { anchor: "(tabs)" };

export default function AppLayout() {
  const stackOptions = useStackScreenOptions();
  const insets = useSafeAreaInsets();
  return (
    <ToastProvider bottomOffset={insets.bottom + TOAST_CLEARANCE}>
      <Stack screenOptions={{ ...stackOptions, headerShown: false }}>
        <Stack.Screen name="(tabs)" options={{ title: ROOT_TAB_TITLE }} />
      </Stack>
    </ToastProvider>
  );
}
