import { ITEM_SEARCH_DEBOUNCE_MS, FIRST_RESULT_COUNT, MORE_RESULTS_STEP } from "@mygamingassistant/api-client/wow/data/itemSearchConfig";
import { useItemSearch } from "@mygamingassistant/api-client/wow/hooks/useItemSearch";
import type { ClientItem } from "@mygamingassistant/api-client/wow/types/clientItem";
import type { ClientItemList } from "@mygamingassistant/api-client/wow/types/clientItemList";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fixtureList } from "./wowClientItemsFixture";

const MANY = FIRST_RESULT_COUNT + MORE_RESULTS_STEP + 3;

function manyHelms(): ClientItemList {
  const base = fixtureList();
  const template = base.items.find((item) => item.slot === "head" && item.classes === null)!;
  const items: ClientItem[] = Array.from({ length: MANY }, (_, at) => ({ ...template, id: 900000 + at, name: `Test Helm ${at}` }));
  return { ...base, items, byId: new Map(items.map((item) => [item.id, item])), searchNames: items.map((item) => item.name.toLowerCase()), searchWords: items.map((item) => item.name.toLowerCase().split(" ")) };
}

const typeAndWait = (query: (value: string) => void, value: string) => {
  act(() => query(value));
  act(() => {
    vi.advanceTimersByTime(ITEM_SEARCH_DEBOUNCE_MS);
  });
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("useItemSearch", () => {
  it("searches only once typing pauses, and not for a name too short to search", () => {
    const { result } = renderHook(() => useItemSearch(manyHelms(), "warrior", "level60"));
    act(() => result.current.setQuery("test helm"));
    expect(result.current.searchable).toBe(false);
    act(() => {
      vi.advanceTimersByTime(ITEM_SEARCH_DEBOUNCE_MS);
    });
    expect(result.current.searchable).toBe(true);
    expect(result.current.result.items).toHaveLength(MANY);
  });

  it("shows a first page, more a step at a time, and starts over on a new search", () => {
    const { result } = renderHook(() => useItemSearch(manyHelms(), "warrior", "level60"));
    typeAndWait(result.current.setQuery, "test helm");
    expect(result.current.shown).toHaveLength(FIRST_RESULT_COUNT);
    expect(result.current.remaining).toBe(MANY - FIRST_RESULT_COUNT);
    act(() => result.current.showMore());
    expect(result.current.shown).toHaveLength(FIRST_RESULT_COUNT + MORE_RESULTS_STEP);
    typeAndWait(result.current.setQuery, "test helm 1");
    expect(result.current.shown.length).toBeLessThanOrEqual(FIRST_RESULT_COUNT);
    expect(result.current.remaining).toBe(Math.max(0, result.current.result.items.length - FIRST_RESULT_COUNT));
  });

  it("changes its key for each new search", () => {
    const { result } = renderHook(() => useItemSearch(manyHelms(), "warrior", "level60"));
    typeAndWait(result.current.setQuery, "test helm");
    const first = result.current.searchKey;
    act(() => result.current.setSlot("chest"));
    expect(result.current.searchKey).not.toBe(first);
  });

  it("counts what the filters hide when they leave nothing, and clearing them shows it", () => {
    const { result } = renderHook(() => useItemSearch(manyHelms(), "warrior", "level60"));
    act(() => result.current.setSlot("chest"));
    typeAndWait(result.current.setQuery, "test helm");
    expect(result.current.result.items).toHaveLength(0);
    expect(result.current.hiddenByFilters).toBe(MANY);
    act(() => result.current.clearFilters());
    expect(result.current.slot).toBeNull();
    expect(result.current.classOnly).toBe(false);
    expect(result.current.result.items).toHaveLength(MANY);
    expect(result.current.hiddenByFilters).toBe(0);
  });

  it("is empty without a list, and a slot limit fixes the filters", () => {
    const { result } = renderHook(() => useItemSearch(null, "warrior", "level60"));
    typeAndWait(result.current.setQuery, "test helm");
    expect(result.current.result.items).toHaveLength(0);
    const limited = renderHook(() => useItemSearch(manyHelms(), "warrior", "level60", { label: "head", fits: (item) => item.slot === "head" }));
    act(() => limited.result.current.setSlot("chest"));
    typeAndWait(limited.result.current.setQuery, "test helm");
    expect(limited.result.current.result.items).toHaveLength(MANY);
    expect(limited.result.current.hiddenByFilters).toBe(0);
  });
});
