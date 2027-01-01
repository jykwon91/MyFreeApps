import { act, renderHook } from "@testing-library/react-native";
import type { MutableRefObject } from "react";
import { AppState } from "react-native";
import { TURNSTILE_TOKEN_MAX_AGE_MS } from "../constants/turnstile";
import { useTurnstileChallenge } from "../hooks/useTurnstileChallenge";
import type { TurnstileChallengeHandle } from "../types/TurnstileChallengeHandle";

type AppStateListener = (state: string) => void;

const SITE_KEY = "site-key";
const WEBSITE = "https://app.example.org";
const NOW = new Date("2026-12-27T12:00:00Z");

let listeners: AppStateListener[];
let removed: jest.Mock;

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  listeners = [];
  removed = jest.fn();
  jest.spyOn(AppState, "addEventListener").mockImplementation(((_: string, listener: AppStateListener) => {
    listeners.push(listener);
    return { remove: removed };
  }) as unknown as typeof AppState.addEventListener);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

async function setUp() {
  const hook = await renderHook(() => useTurnstileChallenge(SITE_KEY, WEBSITE));
  const reset = jest.fn();
  const ref = hook.result.current.challengeProps.ref as MutableRefObject<TurnstileChallengeHandle | null>;
  ref.current = { reset } as unknown as TurnstileChallengeHandle;
  return { ...hook, reset };
}

const returnToApp = async () => act(async () => listeners.forEach((listener) => listener("active")));
const tokenArrives = async (hook: Awaited<ReturnType<typeof setUp>>, token = "tok-1") =>
  act(async () => hook.result.current.challengeProps.onToken(token));
const passMs = async (ms: number) => act(async () => jest.setSystemTime(Date.now() + ms));

describe("useTurnstileChallenge token age", () => {
  it("keeps a token that is still fresh when the app comes back", async () => {
    const hook = await setUp();
    await tokenArrives(hook);
    await passMs(TURNSTILE_TOKEN_MAX_AGE_MS - 1000);
    await returnToApp();
    expect(hook.result.current.token).toBe("tok-1");
    expect(hook.result.current.isReady).toBe(true);
    expect(hook.reset).not.toHaveBeenCalled();
  });

  it("drops a token that went stale in the background and starts the check again", async () => {
    const hook = await setUp();
    await tokenArrives(hook);
    await passMs(TURNSTILE_TOKEN_MAX_AGE_MS + 1000);
    await returnToApp();
    expect(hook.result.current.token).toBe("");
    expect(hook.result.current.isReady).toBe(false);
    expect(hook.reset).toHaveBeenCalledTimes(1);
  });

  it("does nothing on coming back when no token is held", async () => {
    const hook = await setUp();
    await passMs(TURNSTILE_TOKEN_MAX_AGE_MS * 2);
    await returnToApp();
    expect(hook.reset).not.toHaveBeenCalled();
  });

  it("counts a new token's age from when it arrived, not from the old one", async () => {
    const hook = await setUp();
    await tokenArrives(hook, "tok-1");
    await passMs(TURNSTILE_TOKEN_MAX_AGE_MS - 1000);
    await tokenArrives(hook, "tok-2");
    await passMs(TURNSTILE_TOKEN_MAX_AGE_MS - 1000);
    await returnToApp();
    expect(hook.result.current.token).toBe("tok-2");
  });

  it("forgets an age once the token is spent or expired", async () => {
    const hook = await setUp();
    await tokenArrives(hook);
    await act(async () => hook.result.current.challengeProps.onExpire());
    await passMs(TURNSTILE_TOKEN_MAX_AGE_MS * 2);
    await returnToApp();
    expect(hook.reset).not.toHaveBeenCalled();
  });

  it("ignores the app leaving, and stops listening on unmount", async () => {
    const hook = await setUp();
    await tokenArrives(hook);
    await passMs(TURNSTILE_TOKEN_MAX_AGE_MS * 2);
    await act(async () => listeners.forEach((listener) => listener("background")));
    expect(hook.result.current.token).toBe("tok-1");
    await hook.unmount();
    expect(removed).toHaveBeenCalled();
  });
});
