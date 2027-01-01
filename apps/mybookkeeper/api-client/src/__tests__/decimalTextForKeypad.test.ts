import { describe, expect, it } from "vitest";
import { decimalTextForKeypad } from "../utils/decimalTextForKeypad";
import { normalizeMoneyText } from "../utils/normalizeMoneyText";

describe("decimalTextForKeypad", () => {
  it("leaves a server decimal alone on a dot keypad", () => {
    expect(decimalTextForKeypad("1200.50", ".")).toBe("1200.50");
    expect(decimalTextForKeypad(12.5, ".")).toBe("12.5");
  });

  it("uses the comma on a comma keypad", () => {
    expect(decimalTextForKeypad("1200.50", ",")).toBe("1200,50");
    expect(decimalTextForKeypad(12.5, ",")).toBe("12,5");
    expect(decimalTextForKeypad("250", ",")).toBe("250");
  });

  it("is blank for no value", () => {
    expect(decimalTextForKeypad(null, ",")).toBe("");
    expect(decimalTextForKeypad(undefined, ".")).toBe("");
  });

  it.each([".", ","] as const)("an opened amount plus a typed digit is never read as thousands on a %s keypad", (separator) => {
    const opened = decimalTextForKeypad("250.50", separator);
    expect(normalizeMoneyText(opened, separator)).toBe("250.50");
    expect(normalizeMoneyText(`${opened}5`, separator)).toBeUndefined();
  });
});
