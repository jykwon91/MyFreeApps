import { describe, expect, it } from "vitest";
import type { PersonListResponse } from "../types/person/person-list-response";
import { listWithPersonPatch } from "../utils/listWithPersonPatch";

const list = { items: [{ id: "p-1" }, { id: "p-2" }], total: 2 } as unknown as PersonListResponse;

describe("listWithPersonPatch", () => {
  it("changes the one person in place and leaves the rest", () => {
    expect(listWithPersonPatch(list, "p-2", { connection_note: "Hi" }).items).toEqual([{ id: "p-1" }, { id: "p-2", connection_note: "Hi" }]);
  });

  it("returns the very same list when the person isn't in it", () => {
    expect(listWithPersonPatch(list, "p-9", { connection_note: "Hi" })).toBe(list);
  });
});
