import { TOAST_CLEARANCE, ToastProvider, useStackScreenOptions } from "@platform/mobile";
import { Stack } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GAMES_TAB } from "../../src/constants/tabs";

// A cold deep link to a screen above the tabs still has the tabs underneath.
export const unstable_settings = { anchor: "(tabs)" };

export default function AppLayout() {
  const stackOptions = useStackScreenOptions();
  const insets = useSafeAreaInsets();
  return (
    <ToastProvider bottomOffset={insets.bottom + TOAST_CLEARANCE}>
      <Stack screenOptions={{ ...stackOptions, headerShown: false }}>
        <Stack.Screen name="(tabs)" options={{ title: GAMES_TAB.title }} />
      </Stack>
    </ToastProvider>
  );
}
