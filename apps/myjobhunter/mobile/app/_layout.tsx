import { clearDataExportFiles, clearPickerCopies, RootProviders, useReportedScreen } from "@platform/mobile";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { Provider } from "react-redux";
import RootStack from "../src/features/account/RootStack";
import { clearResumeExportFiles } from "../src/lib/resumeExportFiles";
import { session } from "../src/lib/session";
import { store } from "../src/lib/store";

export default function RootLayout() {
  useReportedScreen();
  useEffect(() => {
    clearDataExportFiles();
    clearResumeExportFiles();
    clearPickerCopies();
  }, []);

  return (
    <Provider store={store}>
      <RootProviders session={session}>
        <StatusBar style="auto" />
        <RootStack />
      </RootProviders>
    </Provider>
  );
}
