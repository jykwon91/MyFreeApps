// @vitest-environment jsdom
// renderHook needs a DOM; the package's own code still runs DOM-free in every other test.
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useStableTabOrder } from "../hooks/useStableTabOrder";
import type { QuickList } from "../types/quick-list/quick-list";
import { APPS, GROCERIES, UNSORTED } from "./fixtures/quickListFixtures";

function names(lists: readonly QuickList[]): string[] {
  return lists.map((list) => list.name);
}

describe("useStableTabOrder", () => {
  it("keeps Unsorted where it was as its count falls to zero, and reorders on a reload", () => {
    const withLoose = [{ ...UNSORTED, open_count: 1 }, APPS, GROCERIES];
    const { result, rerender } = renderHook(({ lists, reloadKey }) => useStableTabOrder(lists, reloadKey), {
      initialProps: { lists: withLoose, reloadKey: 0 },
    });
    expect(names(result.current)[0]).toBe("Unsorted");

    const emptied = [{ ...UNSORTED, open_count: 0 }, APPS, GROCERIES];
    rerender({ lists: emptied, reloadKey: 0 });
    expect(names(result.current)[0]).toBe("Unsorted");
    expect(result.current[0]?.open_count).toBe(0);

    rerender({ lists: emptied, reloadKey: 1 });
    const reordered = names(result.current);
    expect(reordered[reordered.length - 1]).toBe("Unsorted");
  });
});
