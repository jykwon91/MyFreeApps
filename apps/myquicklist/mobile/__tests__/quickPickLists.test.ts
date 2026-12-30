import { APPS, GROCERIES, UNSORTED, entryOf } from "@myquicklist/api-client/__tests__/fixtures/quickListFixtures";
import { listsById } from "@myquicklist/api-client/utils/listsById";
import { quickPickLists } from "../src/utils/quickPickLists";

const LISTS = [UNSORTED, APPS, GROCERIES];
const BY_ID = listsById(LISTS);
const names = (entry: Parameters<typeof quickPickLists>[0], lists = LISTS) => quickPickLists(entry, lists, listsById(lists)).map((list) => list.name);

describe("quickPickLists", () => {
  it("offers every list but Unsorted, in order, for a note the categorizer failed on", () => {
    expect(names(entryOf({ category_status: "failed" }))).toEqual(["App ideas", "Groceries"]);
  });

  it("offers them for a sorted or corrected note that sits on Unsorted", () => {
    expect(names(entryOf({ category_status: "sorted" }))).toEqual(["App ideas", "Groceries"]);
    expect(names(entryOf({ category_status: "corrected" }))).toEqual(["App ideas", "Groceries"]);
  });

  it("leaves out the list a failed note is already on", () => {
    expect(names(entryOf({ category_status: "failed", list_id: APPS.id }))).toEqual(["Groceries"]);
  });

  it("offers nothing while a note is still sorting, or once it is filed", () => {
    expect(names(entryOf({ category_status: "pending" }))).toEqual([]);
    expect(names(entryOf({ category_status: "sorted", list_id: GROCERIES.id }))).toEqual([]);
    expect(names(entryOf({ category_status: "corrected", list_id: GROCERIES.id }))).toEqual([]);
  });

  it("offers nothing when the user has no list besides Unsorted", () => {
    expect(names(entryOf({ category_status: "failed" }), [UNSORTED])).toEqual([]);
    expect(BY_ID.size).toBe(3);
  });
});
