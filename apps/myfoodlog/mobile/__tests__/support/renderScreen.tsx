import { ToastProvider } from "@platform/mobile";
import { baseApi } from "@platform/core/store/baseApi";
import { render } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { Provider } from "react-redux";
import { makeStore } from "../../src/lib/store";

let current: ReturnType<typeof makeStore> | null = null;

/** Renders a screen as the app does: with its own store and the toast host. */
export async function renderScreen(screenElement: ReactElement): Promise<void> {
  current = makeStore();
  await render(
    <Provider store={current}>
      <ToastProvider bottomOffset={0}>{screenElement}</ToastProvider>
    </Provider>,
  );
}

/** Clears the last screen's cache timers, which would otherwise outlive the test. */
export function resetScreenStore(): void {
  current?.dispatch(baseApi.util.resetApiState());
  current = null;
}
