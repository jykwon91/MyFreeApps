import { clearDataExportFiles, RootProviders, useReportedScreen } from "@platform/mobile";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Provider } from "react-redux";
import RootStack from "../src/features/account/RootStack";
import { session } from "../src/lib/session";
import { store } from "../src/lib/store";

export default function RootLayout() {
  useReportedScreen();
  // A copy left behind if the app was killed while the share sheet had it.
  useEffect(() => {
    clearDataExportFiles();
  }, []);
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Provider store={store}>
        <RootProviders session={session}>
          <StatusBar style="auto" />
          <RootStack />
        </RootProviders>
      </Provider>
    </GestureHandlerRootView>
  );
}
