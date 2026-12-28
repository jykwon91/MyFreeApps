import { ToastProvider } from "@platform/mobile";
import { baseApi } from "@platform/core/store/baseApi";
import { render } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Provider } from "react-redux";
import { makeStore } from "../../src/lib/store";

let current: ReturnType<typeof makeStore> | null = null;

/** Renders a screen as the app does: under the gesture root, with its own store and the toast host. */
export async function renderScreen(screenElement: ReactElement): Promise<ReturnType<typeof makeStore>> {
  current = makeStore();
  await render(
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Provider store={current}>
        <ToastProvider bottomOffset={0}>{screenElement}</ToastProvider>
      </Provider>
    </GestureHandlerRootView>,
  );
  return current;
}

/** Clears the last screen's cache timers, which would otherwise outlive the test. */
export function resetScreenStore(): void {
  current?.dispatch(baseApi.util.resetApiState());
  current = null;
}
