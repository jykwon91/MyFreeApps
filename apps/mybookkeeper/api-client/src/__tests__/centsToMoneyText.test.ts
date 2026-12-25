import { describe, expect, it } from "vitest";
import { centsToMoneyText } from "../utils/centsToMoneyText";
import { moneyTextToCents } from "../utils/moneyTextToCents";

describe("centsToMoneyText", () => {
  it("is blank for no amount", () => {
    expect(centsToMoneyText(null, ".")).toBe("");
    expect(centsToMoneyText(null, ",")).toBe("");
  });

  it("uses the keypad's own separator", () => {
    expect(centsToMoneyText(250_050, ".")).toBe("2500.5");
    expect(centsToMoneyText(250_050, ",")).toBe("2500,5");
  });

  it("leaves a whole number without a separator", () => {
    expect(centsToMoneyText(25_000_000, ",")).toBe("250000");
  });

  it.each([".", ","] as const)("reads back as the same cents with a %s keypad", (separator) => {
    for (const cents of [1, 99, 100, 123_456, 25_000_001]) {
      expect(moneyTextToCents(centsToMoneyText(cents, separator), separator)).toBe(cents);
    }
  });
});
