// @vitest-environment jsdom
// renderHook needs a DOM; the package's own code still runs DOM-free in every other test.
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePollPendingEntries } from "../hooks/usePollPendingEntries";
import type { Entry } from "../types/entry/entry";

function entry(id: string, category_status: Entry["category_status"]): Entry {
  return {
    id,
    list_id: "unsorted",
    text: id,
    client_id: id,
    captured_at: "2026-12-27T10:00:00Z",
    category_status,
    confidence: null,
    category_error: null,
    suggested_list_id: null,
    done: false,
    consume_tag: null,
    created_at: "2026-12-27T10:00:00Z",
    updated_at: "2026-12-27T10:00:00Z",
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("usePollPendingEntries", () => {
  it("reloads every 2 s while a note is pending, and calls it stalled after a minute", () => {
    const refetch = vi.fn();
    const { result } = renderHook(() => usePollPendingEntries([entry("a", "pending")], refetch, true));
    act(() => vi.advanceTimersByTime(2_000));
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(result.current.has("a")).toBe(false);

    act(() => vi.advanceTimersByTime(58_000));
    expect(result.current.has("a")).toBe(true);
    const calls = refetch.mock.calls.length;
    act(() => vi.advanceTimersByTime(10_000));
    expect(refetch).toHaveBeenCalledTimes(calls);
  });

  it("doesn't poll when nothing is pending", () => {
    const refetch = vi.fn();
    renderHook(() => usePollPendingEntries([entry("a", "sorted")], refetch, true));
    act(() => vi.advanceTimersByTime(10_000));
    expect(refetch).not.toHaveBeenCalled();
  });

  it("stops once the note is sorted", () => {
    const refetch = vi.fn();
    const { rerender } = renderHook(({ entries }) => usePollPendingEntries(entries, refetch, true), {
      initialProps: { entries: [entry("a", "pending")] },
    });
    act(() => vi.advanceTimersByTime(2_000));
    rerender({ entries: [entry("a", "sorted")] });
    act(() => vi.advanceTimersByTime(10_000));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("pauses while not active (a hidden tab, a backgrounded app) and resumes when active again", () => {
    const refetch = vi.fn();
    const { rerender } = renderHook(({ isActive }) => usePollPendingEntries([entry("a", "pending")], refetch, isActive), {
      initialProps: { isActive: false },
    });
    act(() => vi.advanceTimersByTime(10_000));
    expect(refetch).not.toHaveBeenCalled();
    rerender({ isActive: true });
    act(() => vi.advanceTimersByTime(2_000));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});
