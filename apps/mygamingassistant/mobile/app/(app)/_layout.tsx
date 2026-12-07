import { TOAST_CLEARANCE, ToastProvider, useStackScreenOptions } from "@platform/mobile";
import { Stack } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import WowToastBridge from "../../src/features/wow/shared/WowToastBridge";
import { GAMES_TAB } from "../../src/constants/tabs";
import { WOW_GAME_NAME } from "../../src/constants/wowMenu";

// A cold deep link to a screen above the tabs still has the tabs underneath.
export const unstable_settings = { anchor: "(tabs)" };

export default function AppLayout() {
  const stackOptions = useStackScreenOptions();
  const insets = useSafeAreaInsets();
  return (
    <ToastProvider bottomOffset={insets.bottom + TOAST_CLEARANCE}>
      <WowToastBridge />
      <Stack screenOptions={{ ...stackOptions, headerShown: false }}>
        <Stack.Screen name="(tabs)" options={{ title: GAMES_TAB.title }} />
        {/* Its screens have headers of their own; this is what iOS names the Back button of a screen opened over them. */}
        <Stack.Screen name="wow-forever" options={{ title: WOW_GAME_NAME }} />
      </Stack>
    </ToastProvider>
  );
}
