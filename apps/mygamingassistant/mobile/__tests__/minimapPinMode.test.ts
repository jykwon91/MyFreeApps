import { focusedLineupPosition } from "../src/utils/focusedLineupPosition";
import { parsePinMode, pinModeParam } from "../src/utils/minimapPinMode";
import { BOTH_ENDS, STAND_ONLY, TARGET_ONLY } from "../test-support/minimapFixtures";

describe("the pins in the address", () => {
  it("are both when the address says nothing or something else, as on the website", () => {
    expect(parsePinMode(undefined)).toBe("both");
    expect(parsePinMode("sideways")).toBe("both");
    expect(parsePinMode("")).toBe("both");
  });
  it("are what the address names, and off is none", () => {
    expect(parsePinMode("stand")).toBe("stand");
    expect(parsePinMode("target")).toBe("target");
    expect(parsePinMode(["target", "stand"])).toBe("target");
    expect(parsePinMode("off")).toBeNull();
  });
  it("write off out, so it isn't read as both", () => {
    expect(pinModeParam(null)).toBe("off");
    expect(pinModeParam("stand")).toBe("stand");
    expect(parsePinMode(pinModeParam(null))).toBeNull();
  });
});

describe("a lineup's place in the board's list", () => {
  const sections = [{ data: [BOTH_ENDS, TARGET_ONLY] }, { data: [STAND_ONLY] }];
  it("is its section and row", () => {
    expect(focusedLineupPosition(sections, STAND_ONLY.id)).toEqual({ sectionIndex: 1, itemIndex: 0 });
    expect(focusedLineupPosition(sections, TARGET_ONLY.id)).toEqual({ sectionIndex: 0, itemIndex: 1 });
  });
  it("is nothing when it isn't listed, or none was asked for", () => {
    expect(focusedLineupPosition(sections, "missing")).toBeNull();
    expect(focusedLineupPosition(sections, null)).toBeNull();
  });
});
