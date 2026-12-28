import { describe, expect, it } from "vitest";
import { orderListTabs, selectedListId } from "../utils/orderListTabs";
import { APPS, GROCERIES, UNSORTED, WATCH } from "./fixtures/quickListFixtures";

const LISTS = [GROCERIES, UNSORTED, WATCH, APPS];

describe("orderListTabs", () => {
  it("puts an empty Unsorted last, after the lists in sort order", () => {
    expect(orderListTabs(LISTS).map((list) => list.name)).toEqual(["App ideas", "To watch and listen", "Groceries", "Unsorted"]);
  });

  it("puts Unsorted first while it has notes to deal with", () => {
    const busy = [GROCERIES, { ...UNSORTED, open_count: 2 }, APPS];
    expect(orderListTabs(busy).map((list) => list.name)).toEqual(["Unsorted", "App ideas", "Groceries"]);
  });
});

describe("selectedListId", () => {
  it("is the list the URL names, else the first tab", () => {
    const tabs = orderListTabs(LISTS);
    expect(selectedListId(tabs, GROCERIES.id)).toBe(GROCERIES.id);
    expect(selectedListId(tabs, null)).toBe(APPS.id);
    expect(selectedListId(tabs, "gone")).toBe(APPS.id);
    expect(selectedListId([], null)).toBeNull();
  });
});
