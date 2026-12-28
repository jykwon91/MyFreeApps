import { describe, expect, it } from "vitest";
import { revertChanges } from "../utils/revertChanges";
import { entryOf } from "./fixtures/quickListFixtures";

describe("revertChanges", () => {
  it("puts back only the given fields, leaving the rest as they are now", () => {
    const before = entryOf({ done: false, consume_tag: null });
    const now = { ...before, done: true, consume_tag: "movie" as const };
    expect(revertChanges(now, before, new Set(["done"]))).toMatchObject({ done: false, consume_tag: "movie" });
  });
});
