/** The saved checklists: what survives a data refresh, the size limit, Undo, and every screen seeing the same ticks. */
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { webPlatform } from "@/games/wow-forever/web/webPlatform";
import { configureWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { RARES_CHECKLIST_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/rares/raresConfig";
import { QUESTS_DONE_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/dungeons/questProgressConfig";
import { useChecklist } from "@mygamingassistant/api-client/wow/hooks/useChecklist";
import { useQuestsDone } from "@mygamingassistant/api-client/wow/hooks/useQuestsDone";
import { CHECKLIST_MAX_IDS } from "@mygamingassistant/api-client/wow/lib/checklists/createIdSetStore";

const KEY = RARES_CHECKLIST_STORAGE_KEY;
const saved = (key: string = KEY): unknown => JSON.parse(window.localStorage.getItem(key) ?? "null");

beforeEach(() => window.localStorage.clear());
afterEach(() => {
  vi.restoreAllMocks();
  configureWowPlatform(webPlatform);
});

describe("a checklist's saved ids", () => {
  it("keeps an id the current data doesn't have when another is ticked", () => {
    window.localStorage.setItem(KEY, JSON.stringify(["999", "1"]));
    const { result } = renderHook(() => useChecklist(KEY));
    act(() => void result.current.toggle("2"));
    expect(new Set(saved() as string[])).toEqual(new Set(["999", "1", "2"]));
  });

  it("keeps it when another is unticked", () => {
    window.localStorage.setItem(KEY, JSON.stringify(["999", "1"]));
    const { result } = renderHook(() => useChecklist(KEY));
    act(() => void result.current.toggle("1"));
    expect(saved()).toEqual(["999"]);
  });

  it("keeps the bare array the website has always saved", () => {
    const { result } = renderHook(() => useChecklist(KEY));
    act(() => void result.current.toggle("7"));
    expect(saved()).toEqual(["7"]);
  });

  it("ignores values that aren't ids", () => {
    window.localStorage.setItem(KEY, JSON.stringify(["1", 2, null, { a: 1 }]));
    const { result } = renderHook(() => useChecklist(KEY));
    expect([...result.current.checked]).toEqual(["1"]);
  });

  it("keeps quest ids it doesn't know, as numbers", () => {
    window.localStorage.setItem(QUESTS_DONE_STORAGE_KEY, JSON.stringify([900001, 5]));
    const { result } = renderHook(() => useQuestsDone());
    act(() => void result.current.setDone([6], true));
    expect(new Set(saved(QUESTS_DONE_STORAGE_KEY) as number[])).toEqual(new Set([900001, 5, 6]));
  });
});

describe("the size limit", () => {
  const ids = (count: number): string[] => Array.from({ length: count }, (_, i) => String(i));

  it("saves a list that is exactly at the limit", () => {
    const { result } = renderHook(() => useChecklist(KEY));
    act(() => void result.current.setMany(ids(CHECKLIST_MAX_IDS), true));
    expect((saved() as string[]).length).toBe(CHECKLIST_MAX_IDS);
  });

  it("refuses a write over the limit, keeps it in memory and reports it once", () => {
    const report = vi.fn();
    configureWowPlatform({ ...webPlatform, report });
    window.localStorage.setItem(KEY, JSON.stringify(ids(CHECKLIST_MAX_IDS)));
    const { result } = renderHook(() => useChecklist(KEY));
    act(() => void result.current.toggle("over"));
    expect(result.current.checked.has("over")).toBe(true);
    expect((saved() as string[]).includes("over")).toBe(false);
    act(() => void result.current.toggle("over again"));
    expect(report).toHaveBeenCalledTimes(1);
    expect(report.mock.calls[0][0]).toMatchObject({ code: "wow_checklist_too_big" });
  });
});

describe("Undo", () => {
  it("puts back only the ids a Clear removed, and keeps ticks made after it", () => {
    window.localStorage.setItem(KEY, JSON.stringify(["1", "2", "999"]));
    const { result } = renderHook(() => useChecklist(KEY));
    let undo = () => undefined as void;
    act(() => {
      undo = result.current.clear();
    });
    expect(window.localStorage.getItem(KEY)).toBeNull();
    act(() => void result.current.toggle("3"));
    act(() => undo());
    expect(new Set(saved() as string[])).toEqual(new Set(["1", "2", "999", "3"]));
  });

  it("undoes a many-id untick without touching ids that were already unticked", () => {
    window.localStorage.setItem(KEY, JSON.stringify(["1", "2"]));
    const { result } = renderHook(() => useChecklist(KEY));
    let undo = () => undefined as void;
    act(() => {
      undo = result.current.setMany(["1", "2", "3"], false);
    });
    act(() => undo());
    expect(new Set(saved() as string[])).toEqual(new Set(["1", "2"]));
  });

  it("undoes a tick by unticking only what it ticked", () => {
    window.localStorage.setItem(KEY, JSON.stringify(["1"]));
    const { result } = renderHook(() => useChecklist(KEY));
    let undo = () => undefined as void;
    act(() => {
      undo = result.current.setMany(["1", "2"], true);
    });
    act(() => undo());
    expect(saved()).toEqual(["1"]);
  });

  it("does nothing, and offers an Undo that does nothing, when nothing changes", () => {
    const { result } = renderHook(() => useChecklist(KEY));
    let undo = () => undefined as void;
    act(() => {
      undo = result.current.clear();
    });
    act(() => undo());
    expect(window.localStorage.getItem(KEY)).toBeNull();
  });
});

describe("two screens using one list", () => {
  it("see each other's ticks at once", () => {
    const first = renderHook(() => useChecklist(KEY));
    const second = renderHook(() => useChecklist(KEY));
    act(() => void first.result.current.toggle("1"));
    expect(second.result.current.checked.has("1")).toBe(true);
    act(() => void second.result.current.clear());
    expect(first.result.current.checked.size).toBe(0);
  });

  it("share the quests you've done", () => {
    const first = renderHook(() => useQuestsDone());
    const second = renderHook(() => useQuestsDone());
    act(() => void first.result.current.setDone([10, 11], true));
    expect(second.result.current.done.has(11)).toBe(true);
  });

  it("keep one list apart from another", () => {
    const rares = renderHook(() => useChecklist(KEY));
    const library = renderHook(() => useChecklist("mga.wowForever.library.checklist.v1"));
    act(() => void rares.result.current.toggle("1"));
    expect(library.result.current.checked.size).toBe(0);
  });

  it("follow a change made in another tab", () => {
    const { result } = renderHook(() => useChecklist(KEY));
    act(() => {
      window.localStorage.setItem(KEY, JSON.stringify(["5"]));
      window.dispatchEvent(new StorageEvent("storage", { key: KEY }));
    });
    expect(result.current.checked.has("5")).toBe(true);
  });
});
