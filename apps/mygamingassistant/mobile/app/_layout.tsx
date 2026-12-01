import { RootProviders, useReportedScreen } from "@platform/mobile";
import { StatusBar } from "expo-status-bar";
import { Provider } from "react-redux";
import RootStack from "../src/features/navigation/RootStack";
import { store } from "../src/lib/store";

export default function RootLayout() {
  useReportedScreen();
  return (
    <Provider store={store}>
      <RootProviders>
        <StatusBar style="auto" />
        <RootStack />
      </RootProviders>
    </Provider>
  );
}
