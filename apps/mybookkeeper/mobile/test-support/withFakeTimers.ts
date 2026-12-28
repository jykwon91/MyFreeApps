import { cleanup } from "@testing-library/react-native";

/**
 * Runs a test body on Jest's fake clock. Redux Toolkit tells screens of a store update on a timer; if
 * that timer is still pending when the fake clock goes away it is dropped, and the shared store
 * never notifies a screen again, which fails the tests after this one. So the screen is unmounted
 * (so nothing polls or asks again) and what is pending runs out before the real clock comes back.
 */
export async function withFakeTimers(body: () => Promise<void>): Promise<void> {
  jest.useFakeTimers();
  try {
    await body();
  } finally {
    await cleanup();
    jest.runAllTimers();
    jest.useRealTimers();
  }
}
