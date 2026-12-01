import { describe, it, expect } from "vitest";
import { formatUsMobile, toUsMobileE164 } from "@/shared/utils/us-mobile-number";

describe("toUsMobileE164", () => {
  it.each([
    ["(713) 555-0100", "+17135550100"],
    ["713.555.0100", "+17135550100"],
    ["1 713 555 0100", "+17135550100"],
    ["+1 713 555 0100", "+17135550100"],
    ["+44 20 7946 0958", null],
    ["555-0100", null],
    ["", null],
  ])("%s -> %s", (raw, expected) => {
    expect(toUsMobileE164(raw)).toBe(expected);
  });
});

describe("formatUsMobile", () => {
  it("formats a +1 number for reading", () => {
    expect(formatUsMobile("+17135550100")).toBe("(713) 555-0100");
  });

  it("leaves anything else as stored", () => {
    expect(formatUsMobile("+442079460958")).toBe("+442079460958");
  });
});
