// @vitest-environment jsdom
// renderHook needs a DOM; the package's own code still runs DOM-free in every other test.
import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useSortAnnouncements } from "../hooks/useSortAnnouncements";
import type { Entry } from "../types/entry/entry";
import { listsById } from "../utils/listsById";
import { GROCERIES, UNSORTED, entryOf } from "./fixtures/quickListFixtures";

const BY_ID = listsById([UNSORTED, GROCERIES]);

describe("useSortAnnouncements", () => {
  it("says where a note on screen was filed once it's sorted, and nothing for what was already sorted", () => {
    const announce = vi.fn();
    const pending = entryOf({ category_status: "pending" });
    const { rerender } = renderHook(({ entries }: { entries: Entry[] }) => useSortAnnouncements(entries, BY_ID, announce), {
      initialProps: { entries: [pending] },
    });
    expect(announce).not.toHaveBeenCalled();
    rerender({ entries: [{ ...pending, category_status: "sorted", list_id: GROCERIES.id }] });
    expect(announce).toHaveBeenCalledWith("Filed in Groceries.");
  });
});
