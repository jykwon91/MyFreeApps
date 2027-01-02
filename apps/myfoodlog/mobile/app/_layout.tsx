import { RootProviders, useReportedScreen } from "@platform/mobile";
import { StatusBar } from "expo-status-bar";
import { Provider } from "react-redux";
import { useClearReminderWhenAccountLeft } from "../src/hooks/useClearReminderWhenAccountLeft";
import RootStack from "../src/features/account/RootStack";
import { session } from "../src/lib/session";
import { store } from "../src/lib/store";

export default function RootLayout() {
  useReportedScreen();
  useClearReminderWhenAccountLeft();
  return (
    <Provider store={store}>
      <RootProviders session={session}>
        <StatusBar style="auto" />
        <RootStack />
      </RootProviders>
    </Provider>
  );
}
