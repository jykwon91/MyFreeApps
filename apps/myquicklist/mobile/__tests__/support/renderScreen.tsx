import { ToastProvider } from "@platform/mobile";
import { baseApi } from "@platform/core/store/baseApi";
import { render } from "@testing-library/react-native";
import type { OutboxStore } from "@platform/core/types/outbox/outbox-store";
import type { ReactElement } from "react";
import { AppState } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Provider } from "react-redux";
import DeferredDeleteProvider from "../../src/features/entries/DeferredDeleteProvider";
import OutboxProvider from "../../src/features/outbox/OutboxProvider";
import { makeStore } from "../../src/lib/store";
import { memoryOutboxStore } from "@platform/core/__tests__/support/memoryOutboxStore";

let current: ReturnType<typeof makeStore> | null = null;

/**
 * Renders a screen as the app does: under the gesture root, with its own store, the toast host, the outbox (in
 * memory: pass `outbox` to keep its rows across renders, or to look at them, or `openStore` to open it another way)
 * and the shared delete-with-Undo.
 */
export async function renderScreen(
  screenElement: ReactElement,
  outbox: OutboxStore = memoryOutboxStore(),
  openStore: () => Promise<OutboxStore> = () => Promise.resolve(outbox),
): Promise<ReturnType<typeof makeStore>> {
  // Jest's AppState mock has no state of its own; a phone opening the app is "active".
  Object.defineProperty(AppState, "currentState", { value: "active", configurable: true });
  current = makeStore();
  await render(
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Provider store={current}>
        <ToastProvider bottomOffset={0}>
          <OutboxProvider openStore={openStore}>
            <DeferredDeleteProvider>{screenElement}</DeferredDeleteProvider>
          </OutboxProvider>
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
