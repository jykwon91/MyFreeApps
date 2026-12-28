import { describe, expect, it } from "vitest";
import { formatCount } from "../utils/formatCount";
import { listsById } from "../utils/listsById";
import { sortAnnouncement, sortChanges } from "../utils/sortChanges";
import { GROCERIES, UNSORTED, entryOf } from "./fixtures/quickListFixtures";

const LISTS = listsById([UNSORTED, GROCERIES]);

describe("sortChanges", () => {
  it("reports only notes that were pending and the categorizer has finished, by client_id", () => {
    const entries = [
      entryOf({ id: "server-a", client_id: "a", category_status: "sorted", list_id: GROCERIES.id }),
      entryOf({ id: "server-b", client_id: "b", category_status: "failed" }),
      entryOf({ id: "server-c", client_id: "c", category_status: "corrected", list_id: GROCERIES.id }),
      entryOf({ id: "server-d", client_id: "d", category_status: "sorted", list_id: GROCERIES.id }),
      entryOf({ id: "server-e", client_id: "e", category_status: "pending" }),
    ];
    const previous = { a: "pending", b: "pending", c: "pending", d: "sorted", e: "pending" } as const;
    const changes = sortChanges(previous, entries, LISTS);
    expect(changes).toEqual([
      { clientId: "a", filedIn: "Groceries" },
      { clientId: "b", filedIn: null },
    ]);
    expect(changes.map(sortAnnouncement)).toEqual(["Filed in Groceries.", "Left in Unsorted."]);
  });
});

describe("formatCount", () => {
  it("groups thousands", () => {
    expect(formatCount(0)).toBe("0");
    expect(formatCount(10_000)).toBe("10,000");
  });
});
