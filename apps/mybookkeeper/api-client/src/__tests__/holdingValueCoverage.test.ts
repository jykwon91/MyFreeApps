import { describe, expect, it } from "vitest";
import type { HoldingTotals } from "../types/investments/holding-totals";
import { hasNoKnownValue, hasPartialValue } from "../utils/holdingValueCoverage";

function totals(known: number | null, unpriced: number): HoldingTotals {
  return {
    value_cents: known ?? 0, known_value_cents: known, unpriced_count: unpriced,
    cost_basis_cents: null, gain_loss_cents: null, gain_loss_percent: null,
  };
}

describe("holding value coverage", () => {
  it("knows no value only when the server says the known total is null", () => {
    expect(hasNoKnownValue(totals(null, 2))).toBe(true);
    expect(hasNoKnownValue(totals(100, 1))).toBe(false);
    expect(hasNoKnownValue(totals(0, 0))).toBe(false);
    expect(hasNoKnownValue(totals(0, 1))).toBe(false);
  });

  it("is partial only when some holdings are unpriced and some are priced", () => {
    expect(hasPartialValue(totals(100, 1))).toBe(true);
    expect(hasPartialValue(totals(100, 0))).toBe(false);
    expect(hasPartialValue(totals(null, 2))).toBe(false);
    expect(hasPartialValue(totals(0, 0))).toBe(false);
  });
});
