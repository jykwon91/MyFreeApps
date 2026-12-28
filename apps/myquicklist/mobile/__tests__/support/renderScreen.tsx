import { ToastProvider } from "@platform/mobile";
import { baseApi } from "@platform/core/store/baseApi";
import { render } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { AppState } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Provider } from "react-redux";
import DeferredDeleteProvider from "../../src/features/entries/DeferredDeleteProvider";
import { makeStore } from "../../src/lib/store";

let current: ReturnType<typeof makeStore> | null = null;

/** Renders a screen as the app does: under the gesture root, with its own store, the toast host and the shared delete-with-Undo. */
export async function renderScreen(screenElement: ReactElement): Promise<ReturnType<typeof makeStore>> {
  // Jest's AppState mock has no state of its own; a phone opening the app is "active".
  Object.defineProperty(AppState, "currentState", { value: "active", configurable: true });
  current = makeStore();
  await render(
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Provider store={current}>
        <ToastProvider bottomOffset={0}>
          <DeferredDeleteProvider>{screenElement}</DeferredDeleteProvider>
        </ToastProvider>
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
