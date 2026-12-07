/** Clearing a checklist on the website says how many ticks went and can be taken back. */
import { act, renderHook } from "@testing-library/react";
import { subscribe } from "@platform/ui/lib/toast-store";
import type { ToastEvent } from "@platform/ui/types/toast-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useClearChecklist } from "@/games/wow-forever/hooks/useClearChecklist";
import { RARES_CHECKLIST_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/rares/raresConfig";
import { RARES_LIST_COPY } from "@mygamingassistant/api-client/wow/data/rares/raresCopy";
import { useChecklist } from "@mygamingassistant/api-client/wow/hooks/useChecklist";

const KEY = RARES_CHECKLIST_STORAGE_KEY;
const toasts: ToastEvent[] = [];
let stop = () => undefined as void;

beforeEach(() => {
  window.localStorage.clear();
  toasts.length = 0;
  stop = subscribe((toast) => toasts.push(toast));
});
afterEach(() => stop());

function setup(shown: readonly string[]) {
  return renderHook(() => {
    const checklist = useChecklist(KEY);
    return { checklist, clear: useClearChecklist(checklist, shown, RARES_LIST_COPY.cleared) };
  });
}

describe("useClearChecklist", () => {
  it("counts only the ticks the page shows, clears them all and offers Undo", async () => {
    window.localStorage.setItem(KEY, JSON.stringify(["1", "2", "999"]));
    const { result } = setup(["1", "2", "3"]);
    act(() => result.current.clear());
    expect(window.localStorage.getItem(KEY)).toBeNull();
    expect(toasts).toHaveLength(1);
    expect(toasts[0].message).toBe("Cleared 2 seen / killed");
    expect(toasts[0].action?.label).toBe("Undo");
    await act(async () => toasts[0].action?.onClick());
    expect(new Set(JSON.parse(window.localStorage.getItem(KEY) ?? "[]"))).toEqual(new Set(["1", "2", "999"]));
  });

  it("keeps a tick made after the Clear when it is undone", async () => {
    window.localStorage.setItem(KEY, JSON.stringify(["1"]));
    const { result } = setup(["1", "2"]);
    act(() => result.current.clear());
    act(() => void result.current.checklist.toggle("2"));
    await act(async () => toasts[0].action?.onClick());
    expect(new Set(JSON.parse(window.localStorage.getItem(KEY) ?? "[]"))).toEqual(new Set(["1", "2"]));
  });
});
