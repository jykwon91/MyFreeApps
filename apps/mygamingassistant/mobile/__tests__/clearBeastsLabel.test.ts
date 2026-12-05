import { clearBeastsLabel } from "../src/utils/clearBeastsLabel";

describe("what clearing the beasts' filters is called", () => {
  it("names only what is set", () => {
    expect(clearBeastsLabel(true, true)).toBe("Clear search and family");
    expect(clearBeastsLabel(true, false)).toBe("Clear search");
    expect(clearBeastsLabel(false, true)).toBe("Clear family");
    expect(clearBeastsLabel(false, false)).toBeNull();
  });
});
