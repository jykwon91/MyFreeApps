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

describe("cleanPurchasePrice: what the website's field now reads differently", () => {
  it.each([
    ["250.000", ".", null],
    ["250.000,50", ".", "250000.50"],
    ["250000.555", ".", null],
    ["1e5", ".", null],
    ["250000.", ".", null],
    ["250,5", ".", "250.50"],
  ] as const)("%s on a dot keypad is %j (the old cleaner read it by stripping every comma and space)", (text, keypad, expected) => {
    expect(cleanPurchasePrice(text, keypad)).toBe(expected);
  });

  it("still reads the amounts the old cleaner read correctly", () => {
    expect(cleanPurchasePrice("$250,000", ".")).toBe("250000.00");
    expect(cleanPurchasePrice("1 250 000", ".")).toBe("1250000.00");
    expect(cleanPurchasePrice("199999.5", ".")).toBe("199999.50");
  });
});

describe("cleanPurchasePrice: ambiguous and spaced amounts on a comma keypad", () => {
  it("refuses 250,000, which could be cents or thousands", () => {
    expect(cleanPurchasePrice("250,000", ",")).toBeNull();
  });

  it("reads spaced thousands", () => {
    expect(cleanPurchasePrice("1 250 000", ",")).toBe("1250000.00");
  });
});
