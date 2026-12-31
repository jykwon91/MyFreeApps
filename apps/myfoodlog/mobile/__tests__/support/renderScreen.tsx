import { ToastProvider } from "@platform/mobile";
import { baseApi } from "@platform/core/store/baseApi";
import type { OutboxStore } from "@platform/core/types/outbox/outbox-store";
import { memoryOutboxStore } from "@platform/core/__tests__/support/memoryOutboxStore";
import { render } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { Provider } from "react-redux";
import OutboxProvider from "../../src/features/outbox/OutboxProvider";
import { makeStore } from "../../src/lib/store";

let current: ReturnType<typeof makeStore> | null = null;

/** Renders a screen as the app does: with its own store, the toast host and the outbox (in memory: pass `outbox` to keep or look at its rows). */
export async function renderScreen(screenElement: ReactElement, outbox: OutboxStore = memoryOutboxStore()): Promise<void> {
  current = makeStore();
  await render(
    <Provider store={current}>
      <ToastProvider bottomOffset={0}>
        <OutboxProvider openStore={() => Promise.resolve(outbox)}>{screenElement}</OutboxProvider>
      </ToastProvider>
    </Provider>,
  );
}

/** Clears the last screen's cache timers, which would otherwise outlive the test. */
export function resetScreenStore(): void {
  current?.dispatch(baseApi.util.resetApiState());
  current = null;
}
