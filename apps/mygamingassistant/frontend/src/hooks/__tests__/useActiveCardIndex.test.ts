import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useActiveCardIndex } from "@/hooks/useActiveCardIndex";

describe("useActiveCardIndex", () => {
  it("starts at the first card", () => {
    const { result } = renderHook(() => useActiveCardIndex("a"));
    expect(result.current[0]).toBe(0);
  });

  it("keeps the index while the reset key is unchanged", () => {
    const { result, rerender } = renderHook(({ k }) => useActiveCardIndex(k), { initialProps: { k: "a" } });
    act(() => result.current[1](3));
    rerender({ k: "a" });
    expect(result.current[0]).toBe(3);
  });

  it("returns to the first card when the reset key changes", () => {
    const { result, rerender } = renderHook(({ k }) => useActiveCardIndex(k), { initialProps: { k: "a" } });
    act(() => result.current[1](3));
    rerender({ k: "b" });
    expect(result.current[0]).toBe(0);
  });
});
