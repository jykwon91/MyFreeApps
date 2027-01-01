import { clearPickerCopies, RootProviders, useReportedScreen } from "@platform/mobile";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { Provider } from "react-redux";
import RootStack from "../src/features/navigation/RootStack";
import { store } from "../src/lib/store";

export default function RootLayout() {
  useReportedScreen();
  // Files picked for the Advisor that a closed app left behind.
  useEffect(() => {
    clearPickerCopies();
  }, []);
  return (
    <Provider store={store}>
      <RootProviders>
        <StatusBar style="auto" />
        <RootStack />
      </RootProviders>
    </Provider>
  );
}
