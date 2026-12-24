import { describe, expect, it } from "vitest";
import { isLatestWrite, noteWrite } from "../utils/personWrites";

describe("personWrites", () => {
  it("counts a write as latest only until a newer one starts for the same person", () => {
    noteWrite("person-a", "first");
    expect(isLatestWrite("person-a", "first")).toBe(true);

    noteWrite("person-a", "second");
    expect(isLatestWrite("person-a", "first")).toBe(false);
    expect(isLatestWrite("person-a", "second")).toBe(true);
  });

  it("keeps each person's writes apart, and knows nothing about a person never written", () => {
    noteWrite("person-b", "only");
    noteWrite("person-c", "other");

    expect(isLatestWrite("person-b", "only")).toBe(true);
    expect(isLatestWrite("person-never", "only")).toBe(false);
  });
});
