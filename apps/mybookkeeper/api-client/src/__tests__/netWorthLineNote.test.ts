import { describe, expect, it } from "vitest";
import { NET_WORTH_MESSAGES as MSG } from "../constants/netWorthMessages";
import type { NetWorthLine } from "../types/net-worth/net-worth-line";
import { netWorthLineNote } from "../utils/netWorthLineNote";

function aLine(overrides: Partial<NetWorthLine> = {}): NetWorthLine {
  return {
    source: "account", id: "a1", name: "Test Account 1", detail: null, amount_cents: 100_000, currency: "USD",
    as_of: "2026-11-05", is_stale: false, in_total: true, ...overrides,
  };
}

describe("netWorthLineNote", () => {
  it("says since when a current balance is", () => {
    expect(netWorthLineNote(aLine(), "USD")).toBe(MSG.asOf("Nov 5, 2026"));
  });

  it("warns that an old balance may be out of date", () => {
    expect(netWorthLineNote(aLine({ is_stale: true }), "USD")).toBe(MSG.stale("Nov 5, 2026"));
  });

  it("says there is no value yet", () => {
    expect(netWorthLineNote(aLine({ amount_cents: null, as_of: null, in_total: false }), "USD")).toBe(MSG.noValue);
  });

  it("names another currency before anything else", () => {
    expect(netWorthLineNote(aLine({ currency: "EUR", in_total: false, is_stale: true }), "USD")).toBe(MSG.otherCurrency("EUR"));
  });

  it("says a line left out of the total is not in it", () => {
    expect(netWorthLineNote(aLine({ in_total: false }), "USD")).toBe(MSG.notInTotal);
  });
});
