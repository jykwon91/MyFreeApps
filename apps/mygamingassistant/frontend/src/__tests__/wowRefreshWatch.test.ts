import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useRefreshWatch } from "@mygamingassistant/api-client/wow/hooks/useRefreshWatch";

const POLL_MS = 10;
const TIMEOUT_MS = 120;

describe("useRefreshWatch", () => {
  it("polls with the latest refetch and gives up once after the timeout, however often the refetch function changes", async () => {
    const onGiveUp = vi.fn();
    const polled: string[] = [];
    let version = 0;
    const makeRefetch = () => {
      const mine = `refetch-${++version}`;
      return () => polled.push(mine);
    };
    const { rerender } = renderHook(
      ({ refetch }) =>
        useRefreshWatch(true, refetch, {
          pollMs: POLL_MS,
          timeoutMs: TIMEOUT_MS,
          // A screen that re-renders on every poll hands the hook a new function each time.
          onPoll: () => rerender({ refetch: makeRefetch() }),
          onGiveUp,
        }),
      { initialProps: { refetch: makeRefetch() } },
    );
    await waitFor(() => expect(onGiveUp).toHaveBeenCalledTimes(1), { timeout: 2000 });
    expect(new Set(polled).size).toBeGreaterThan(1);
  });

  it("stops polling and never gives up once the refresh is seen to finish", async () => {
    const onGiveUp = vi.fn();
    const refetch = vi.fn();
    const { rerender } = renderHook(({ active }) => useRefreshWatch(active, refetch, { pollMs: POLL_MS, timeoutMs: TIMEOUT_MS, onPoll: vi.fn(), onGiveUp }), { initialProps: { active: true } });
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    rerender({ active: false });
    const calls = refetch.mock.calls.length;
    await new Promise((resolve) => setTimeout(resolve, TIMEOUT_MS * 2));
    expect(refetch.mock.calls.length).toBe(calls);
    expect(onGiveUp).not.toHaveBeenCalled();
  });
});
