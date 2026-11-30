import { describe, expect, it } from "vitest";
import { SPLIT_SECTION_MODE } from "../constants/splitSectionModes";
import { splitSectionMode } from "../utils/splitSectionMode";

describe("splitSectionMode", () => {
  it("shows the editor whenever one is open", () => {
    expect(splitSectionMode(true, false)).toBe(SPLIT_SECTION_MODE.editing);
    expect(splitSectionMode(true, true)).toBe(SPLIT_SECTION_MODE.editing);
  });

  it("shows the saved split when there is one and no editor", () => {
    expect(splitSectionMode(false, true)).toBe(SPLIT_SECTION_MODE.split);
  });

  it("offers a split otherwise", () => {
    expect(splitSectionMode(false, false)).toBe(SPLIT_SECTION_MODE.unsplit);
  });
});
