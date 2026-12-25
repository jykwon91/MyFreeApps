import { describe, expect, it } from "vitest";
import { cleanPurchasePrice } from "../utils/purchasePrice";

describe("cleanPurchasePrice", () => {
  it("accepts dollar signs, commas and cents", () => {
    expect(cleanPurchasePrice("$250,000", ".")).toBe("250000.00");
    expect(cleanPurchasePrice("199999.5", ".")).toBe("199999.50");
  });

  it("is null for blank, zero, negative, junk or too large", () => {
    expect(cleanPurchasePrice("", ".")).toBeNull();
    expect(cleanPurchasePrice("0", ".")).toBeNull();
    expect(cleanPurchasePrice("-5", ".")).toBeNull();
    expect(cleanPurchasePrice("abc", ".")).toBeNull();
    expect(cleanPurchasePrice("10000000000", ".")).toBeNull();
  });
});

describe("cleanPurchasePrice on a comma keypad", () => {
  it("reads the comma as cents, never strips it", () => {
    expect(cleanPurchasePrice("250000,50", ",")).toBe("250000.50");
    expect(cleanPurchasePrice("250.000,50", ",")).toBe("250000.50");
    expect(cleanPurchasePrice("$250.000", ",")).toBe("250000.00");
  });

  it("does not turn 250000,50 into 25,000,050 dollars", () => {
    expect(cleanPurchasePrice("250000,50", ",")).not.toBe("25000050.00");
  });

  it("refuses what it cannot read for sure", () => {
    expect(cleanPurchasePrice("250,5055", ",")).toBeNull();
    expect(cleanPurchasePrice("250.505", ",")).toBe("250505.00");
    expect(cleanPurchasePrice("250,505", ".")).toBe("250505.00");
  });
});
