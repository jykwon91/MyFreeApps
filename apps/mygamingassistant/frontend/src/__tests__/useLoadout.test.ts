/**
 * Unit tests for useLoadout hook + computeEffectiveUtilFilter.
 *
 * Coverage:
 *  - Initial state is empty (no loadout)
 *  - setLoadout replaces the loadout
 *  - toggleLoadout adds/removes a slug
 *  - clearLoadout empties the loadout
 *  - Persists to localStorage
 *  - computeEffectiveUtilFilter: all 4 combinations (empty/empty, set/empty, empty/set, both)
 */
import { renderHook, act, waitFor } from "@testing-library/react";
import { describe, expect, it, beforeEach } from "vitest";
import { useLoadout, computeEffectiveUtilFilter, isLoadoutExcludingAll } from "@/hooks/useLoadout";

beforeEach(() => {
  localStorage.clear();
});

describe("useLoadout", () => {
  it("starts empty", () => {
    const { result } = renderHook(() => useLoadout("val", "side_a"));
    expect(result.current.loadout).toEqual([]);
  });

  it("setLoadout replaces the loadout", () => {
    const { result } = renderHook(() => useLoadout("val", "side_a"));
    act(() => result.current.setLoadout(["smoke", "flash"]));
    expect(result.current.loadout).toEqual(["smoke", "flash"]);
  });

  it("setLoadout deduplicates", () => {
    const { result } = renderHook(() => useLoadout("val", "side_a"));
    act(() => result.current.setLoadout(["smoke", "smoke", "flash"]));
    expect(result.current.loadout).toHaveLength(2);
  });

  it("toggleLoadout adds a slug not in loadout", () => {
    const { result } = renderHook(() => useLoadout("val", "side_a"));
    act(() => result.current.toggleLoadout("smoke"));
    expect(result.current.loadout).toContain("smoke");
  });

  it("toggleLoadout removes a slug already in loadout", () => {
    const { result } = renderHook(() => useLoadout("val", "side_a"));
    act(() => result.current.setLoadout(["smoke", "flash"]));
    act(() => result.current.toggleLoadout("smoke"));
    expect(result.current.loadout).not.toContain("smoke");
    expect(result.current.loadout).toContain("flash");
  });

  it("clearLoadout also drops the loadout saved for the side the view is moving to", async () => {
    localStorage.setItem("mga.loadout.val.any", JSON.stringify(["smoke"]));
    localStorage.setItem("mga.loadout.val.side_b", JSON.stringify(["molly"]));
    const { result, rerender } = renderHook(({ side }) => useLoadout("val", side), { initialProps: { side: "side_a" } });
    act(() => result.current.setLoadout(["flash"]));
    act(() => result.current.clearLoadout("any"));
    rerender({ side: "any" });
    await waitFor(() => expect(localStorage.getItem("mga.loadout.val.any")).toBe("[]"));
    expect(result.current.loadout).toEqual([]);
    expect(localStorage.getItem("mga.loadout.val.side_a")).toBe("[]");
    expect(localStorage.getItem("mga.loadout.val.side_b")).toBe(JSON.stringify(["molly"]));
  });

  it("shows the new side's saved loadout as soon as the side changes", () => {
    localStorage.setItem("mga.loadout.val.side_a", JSON.stringify(["smoke"]));
    localStorage.setItem("mga.loadout.val.side_b", JSON.stringify(["molly"]));
    const { result, rerender } = renderHook(({ side }) => useLoadout("val", side), { initialProps: { side: "side_a" } });
    expect(result.current.loadout).toEqual(["smoke"]);
    rerender({ side: "side_b" });
    expect(result.current.loadout).toEqual(["molly"]);
  });

  it("clearLoadout empties the loadout", () => {
    const { result } = renderHook(() => useLoadout("val", "side_a"));
    act(() => result.current.setLoadout(["smoke", "flash"]));
    act(() => result.current.clearLoadout());
    expect(result.current.loadout).toEqual([]);
  });

  it("persists to localStorage under the correct key", () => {
    const { result } = renderHook(() => useLoadout("cs2", "side_b"));
    act(() => result.current.setLoadout(["molly"]));
    const raw = localStorage.getItem("mga.loadout.cs2.side_b");
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw!);
    expect(parsed).toContain("molly");
  });

  it("loads initial value from localStorage", () => {
    localStorage.setItem("mga.loadout.val.side_a", JSON.stringify(["smoke"]));
    const { result } = renderHook(() => useLoadout("val", "side_a"));
    expect(result.current.loadout).toContain("smoke");
  });

  it("is keyed per (game, side) — separate state for different sides", () => {
    const { result: resultA } = renderHook(() => useLoadout("val", "side_a"));
    const { result: resultB } = renderHook(() => useLoadout("val", "side_b"));
    act(() => resultA.current.setLoadout(["smoke"]));
    expect(resultA.current.loadout).toContain("smoke");
    expect(resultB.current.loadout).not.toContain("smoke");
  });
});

describe("computeEffectiveUtilFilter", () => {
  it("returns [] when both empty — no filter", () => {
    expect(computeEffectiveUtilFilter([], [])).toEqual([]);
  });

  it("returns selectedUtils when loadout empty", () => {
    expect(computeEffectiveUtilFilter([], ["smoke", "flash"])).toEqual(["smoke", "flash"]);
  });

  it("returns loadout when selectedUtils empty", () => {
    expect(computeEffectiveUtilFilter(["smoke", "molly"], [])).toEqual(["smoke", "molly"]);
  });

  it("returns intersection when both set", () => {
    const result = computeEffectiveUtilFilter(["smoke", "molly"], ["smoke", "flash"]);
    expect(result).toEqual(["smoke"]);
  });

  it("returns empty array when intersection is empty (player lacks chip-filtered utils)", () => {
    const result = computeEffectiveUtilFilter(["molly"], ["smoke"]);
    expect(result).toEqual([]);
  });
});

describe("isLoadoutExcludingAll", () => {
  it("is true only when a loadout and chips are both set and share nothing", () => {
    expect(isLoadoutExcludingAll(["smoke"], ["flash"])).toBe(true);
    expect(isLoadoutExcludingAll(["smoke", "flash"], ["flash"])).toBe(false);
    expect(isLoadoutExcludingAll([], ["flash"])).toBe(false);
    expect(isLoadoutExcludingAll(["smoke"], [])).toBe(false);
    expect(isLoadoutExcludingAll([], [])).toBe(false);
  });
});
