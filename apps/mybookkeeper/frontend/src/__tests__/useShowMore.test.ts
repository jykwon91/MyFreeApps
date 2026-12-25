import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useShowMore } from "@mybookkeeper/api-client/hooks/useShowMore";

const items = Array.from({ length: 12 }, (_, index) => index + 1);

describe("useShowMore", () => {
  it("shows the first page and says how many are hidden", () => {
    const { result } = renderHook(() => useShowMore(items, 5));
    expect(result.current.shown).toEqual([1, 2, 3, 4, 5]);
    expect(result.current).toMatchObject({ total: 12, count: 5, remaining: 7, hasMore: true });
  });

  it("adds a page each time, and stops at the end", () => {
    const { result } = renderHook(() => useShowMore(items, 5));
    act(() => result.current.showMore());
    expect(result.current).toMatchObject({ count: 10, remaining: 2, hasMore: true });
    act(() => result.current.showMore());
    expect(result.current).toMatchObject({ count: 12, remaining: 0, hasMore: false });
  });

  it("has nothing more when everything fits on the first page", () => {
    const { result } = renderHook(() => useShowMore([1, 2], 5));
    expect(result.current).toMatchObject({ count: 2, remaining: 0, hasMore: false });
  });
});
