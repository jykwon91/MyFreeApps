import { AppState } from "react-native";
import type { AppStateStatus } from "react-native";
import { untilAppActive } from "../src/lib/untilAppActive";
import { setAppState } from "../test-support/appForeground";

const remove = jest.fn();
let listener: (state: AppStateStatus) => void = () => {};

beforeEach(() => {
  remove.mockClear();
  jest.mocked(AppState.addEventListener).mockImplementation((_type, next) => {
    listener = next as (state: AppStateStatus) => void;
    return { remove };
  });
});

/** Whether the promise has resolved by now. */
async function settled(promise: Promise<void>): Promise<boolean> {
  let done = false;
  void promise.then(() => {
    done = true;
  });
  await Promise.resolve();
  await Promise.resolve();
  return done;
}

describe("untilAppActive", () => {
  it("resolves at once, listening for nothing, when the app is already in the foreground", async () => {
    const wait = untilAppActive();

    expect(await settled(wait.active)).toBe(true);
    expect(AppState.addEventListener).not.toHaveBeenCalled();
  });

  it("resolves on the next return to the foreground, ignoring inactive and background, and stops listening", async () => {
    setAppState("background");
    const wait = untilAppActive();

    listener("inactive");
    listener("background");
    expect(await settled(wait.active)).toBe(false);
    expect(remove).not.toHaveBeenCalled();

    listener("active");
    expect(await settled(wait.active)).toBe(true);
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it("can be called off: it resolves and stops listening, once however often it is cancelled", async () => {
    setAppState("background");
    const wait = untilAppActive();

    wait.cancel();
    wait.cancel();

    expect(await settled(wait.active)).toBe(true);
    expect(remove).toHaveBeenCalledTimes(1);
  });
});
