import { clearDataExportFiles, RootProviders, TOAST_CLEARANCE, ToastProvider, useReportedScreen, useStackScreenOptions } from "@platform/mobile";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Provider } from "react-redux";
import AccountNotice from "../src/features/account/AccountNotice";
import { useCookTimerAlertTaps } from "../src/features/cook/useCookTimerAlertTaps";
import { SUPPORT_BACK_TITLE, SUPPORT_SCREEN_TITLE } from "../src/constants/support";
import { session } from "../src/lib/session";
import { store } from "../src/lib/store";
import { showCookTimerAlertsInForeground } from "../src/services/cookTimerNotifications";

showCookTimerAlertsInForeground();

// A link straight to a recipe still has the tabs behind it to go back to.
export const unstable_settings = { anchor: "(tabs)" };

export default function RootLayout() {
  useReportedScreen();
  const stackOptions = useStackScreenOptions();
  const insets = useSafeAreaInsets();
  useCookTimerAlertTaps();
  // A copy left behind if the app was killed while the share sheet had it.
  useEffect(() => {
    clearDataExportFiles();
  }, []);

  return (
    <Provider store={store}>
      <RootProviders session={session}>
        <ToastProvider bottomOffset={insets.bottom + TOAST_CLEARANCE}>
          <StatusBar style="auto" />
          <Stack screenOptions={stackOptions}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="delete-account" options={{ title: "Delete account", headerBackTitle: "Settings" }} />
            <Stack.Screen name="sign-in" options={{ presentation: "modal", title: "" }} />
            {/* Opened from sign-in, so they push inside its modal and go back to it. */}
            <Stack.Screen name="register" options={{ title: "", headerBackTitle: "Sign in" }} />
            <Stack.Screen name="forgot-password" options={{ title: "", headerBackTitle: "Sign in" }} />
            <Stack.Screen name="support-myfreeapps" options={{ title: SUPPORT_SCREEN_TITLE, headerBackTitle: SUPPORT_BACK_TITLE }} />
            <Stack.Screen name="+not-found" options={{ headerShown: false }} />
          </Stack>
          <AccountNotice />
        </ToastProvider>
      </RootProviders>
    </Provider>
  );
}
