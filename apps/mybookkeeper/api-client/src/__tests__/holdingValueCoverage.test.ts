import { describe, expect, it } from "vitest";
import type { Holding } from "../types/investments/holding";
import { countHoldingsWithoutValue, hasNoKnownValue } from "../utils/holdingValueCoverage";

function holding(valueCents: number | null): Holding {
  return { value_cents: valueCents } as Holding;
}

describe("holding value coverage", () => {
  it("counts only the holdings with no value", () => {
    expect(countHoldingsWithoutValue([holding(100), holding(null), holding(null)])).toBe(2);
    expect(countHoldingsWithoutValue([holding(0)])).toBe(0);
    expect(countHoldingsWithoutValue([])).toBe(0);
  });

  it("knows no value only when there are holdings and every one lacks it", () => {
    expect(hasNoKnownValue([holding(null), holding(null)])).toBe(true);
    expect(hasNoKnownValue([holding(null), holding(100)])).toBe(false);
    expect(hasNoKnownValue([holding(0)])).toBe(false);
    expect(hasNoKnownValue([])).toBe(false);
  });
});
