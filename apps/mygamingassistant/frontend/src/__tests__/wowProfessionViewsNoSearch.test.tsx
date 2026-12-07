import { act, renderHook } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { useCrateView } from "@mygamingassistant/api-client/wow/hooks/useCrateView";
import { useWritView } from "@mygamingassistant/api-client/wow/hooks/useWritView";

function wrapperAt(url: string) {
  return ({ children }: { children: ReactNode }) => createElement(MemoryRouter, { initialEntries: [url] }, children);
}

const NO_LOCATIONS: readonly string[] = [];

describe("useWritView", () => {
  it("has no search box of its own: the page composes one", () => {
    const { result } = renderHook(() => useWritView(NO_LOCATIONS), { wrapper: wrapperAt("/w?q=bolt") });
    expect(result.current).not.toHaveProperty("search");
    expect(result.current.view.filters.query).toBe("bolt");
  });

  it("clearing the filters still deletes ?q= along with the other filters", () => {
    const { result } = renderHook(
      () => ({ view: useWritView(NO_LOCATIONS), location: useLocation() }),
      { wrapper: wrapperAt("/w?q=bolt&tier=journeyman&deals=1&sort=total") },
    );
    act(() => result.current.view.clearFilters());
    const params = new URLSearchParams(result.current.location.search);
    expect(params.has("q")).toBe(false);
    expect(params.has("tier")).toBe(false);
    expect(params.has("deals")).toBe(false);
    expect(params.get("sort")).toBe("total");
  });
});

describe("useCrateView", () => {
  it("has no search box of its own: the page composes one", () => {
    const { result } = renderHook(() => useCrateView(), { wrapper: wrapperAt("/c?q=peace") });
    expect(result.current).not.toHaveProperty("search");
    expect(result.current.view.filters.query).toBe("peace");
  });

  it("clearing the filters still deletes ?q= along with the tier", () => {
    const { result } = renderHook(
      () => ({ view: useCrateView(), location: useLocation() }),
      { wrapper: wrapperAt("/c?q=peace&tier=basic&dir=desc") },
    );
    act(() => result.current.view.clearFilters());
    const params = new URLSearchParams(result.current.location.search);
    expect(params.has("q")).toBe(false);
    expect(params.has("tier")).toBe(false);
    expect(params.get("dir")).toBe("desc");
  });
});
