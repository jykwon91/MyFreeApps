import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { ASK_LIMITS } from "@mygamingassistant/api-client/wow/data/ask/askLimits";
import { useAskTurnstile } from "@mygamingassistant/api-client/wow/hooks/ask/useAskTurnstile";
import { HumanCheckError } from "@mygamingassistant/api-client/wow/lib/ask/humanCheckError";
import type { TurnstileTokenState } from "@mygamingassistant/api-client/wow/types/turnstileTokenState";

const widget = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("@mygamingassistant/api-client/wow/hooks/useTurnstileToken", () => ({ useTurnstileToken: () => widget.current }));

const reset = vi.fn();

function widgetState(over: Partial<TurnstileTokenState>): TurnstileTokenState {
  return { needsToken: true, token: "", resetKey: 0, expired: false, onVerify: () => undefined, onExpire: () => undefined, reset, ...over };
}

beforeEach(() => {
  reset.mockReset();
  widget.current = widgetState({});
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe("useAskTurnstile", () => {
  it("takes the token that is already there, and resets the widget so the next question gets its own", async () => {
    widget.current = widgetState({ token: "token-1" });
    const { result } = renderHook(() => useAskTurnstile());
    await expect(result.current.takeToken(new AbortController().signal)).resolves.toBe("token-1");
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it("asks for no token where the build has no site key", async () => {
    widget.current = widgetState({ needsToken: false });
    const { result } = renderHook(() => useAskTurnstile());
    await expect(result.current.takeToken(new AbortController().signal)).resolves.toBe("");
    expect(reset).not.toHaveBeenCalled();
  });

  it("waits for the token, and gives it once when it arrives", async () => {
    const { result, rerender } = renderHook(() => useAskTurnstile());
    const taken = result.current.takeToken(new AbortController().signal);
    widget.current = widgetState({ token: "late" });
    rerender();
    await expect(taken).resolves.toBe("late");
  });

  it("leaves a widget error that Cloudflare retries by itself alone: the question keeps waiting for the token", async () => {
    const { result, rerender } = renderHook(() => useAskTurnstile());
    const taken = result.current.takeToken(new AbortController().signal);
    widget.current = widgetState({ expired: true });
    rerender();
    expect(reset).not.toHaveBeenCalled();
    widget.current = widgetState({ token: "after-retry" });
    rerender();
    await expect(taken).resolves.toBe("after-retry");
  });

  it("fails the wait when the check takes too long, and starts the check over", async () => {
    const { result } = renderHook(() => useAskTurnstile());
    const taken = result.current.takeToken(new AbortController().signal);
    const outcome = expect(taken).rejects.toBeInstanceOf(HumanCheckError);
    await act(async () => vi.advanceTimersByTimeAsync(ASK_LIMITS.humanCheckWaitMs));
    await outcome;
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it("stops waiting when the question is cancelled, with no timeout left running", async () => {
    const { result } = renderHook(() => useAskTurnstile());
    const controller = new AbortController();
    const taken = result.current.takeToken(controller.signal);
    const outcome = expect(taken).rejects.toMatchObject({ name: "AbortError" });
    controller.abort();
    await outcome;
    await act(async () => vi.advanceTimersByTimeAsync(ASK_LIMITS.humanCheckWaitMs * 2));
    expect(reset).not.toHaveBeenCalled();
  });

  it("does not wait at all for a question already cancelled", async () => {
    const { result } = renderHook(() => useAskTurnstile());
    const controller = new AbortController();
    controller.abort();
    await expect(result.current.takeToken(controller.signal)).rejects.toMatchObject({ name: "AbortError" });
  });
});
