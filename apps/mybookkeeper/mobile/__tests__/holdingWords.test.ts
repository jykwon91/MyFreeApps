import { allocationHint, holdingHint, totalsGainHint } from "../src/features/investments/holdingWords";
import { INVESTMENTS_SCREEN_MESSAGES as MESSAGES } from "../src/constants/investments";
import { aHolding, aHoldingList } from "../test-support/investmentsServer";

const [UP, DOWN, NO_COST, SYNCED] = aHoldingList().holdings;

describe("holdingHint", () => {
  it("states what it is, how much at what price and from when, and the cost basis and gain, printed and spoken", () => {
    expect(holdingHint(UP, true)).toEqual({
      shown: "Test Holding 1 · Test Account 1\n10.5 shares at $250.00 · Price from Dec 18, 2026\nCost basis $2,100.00 · A gain of $525.00 (25.0%)",
      spoken: "Test Holding 1, Test Account 1. 10.5 shares at 250 dollars, Price from Dec 18, 2026. Cost basis 2,100 dollars, A gain of 525 dollars (25.0 percent)",
    });
  });

  it("leaves the account out when the list is of one account", () => {
    expect(holdingHint(UP, false).shown.split("\n")[0]).toBe("Test Holding 1");
  });

  it("states a loss as a loss, with the amount and share unsigned, so the words carry the direction", () => {
    expect(holdingHint(DOWN, false).shown).toContain("A loss of $100.00 (20.0%)");
    expect(holdingHint(DOWN, false).spoken).toContain("A loss of 100 dollars (20.0 percent)");
    expect(holdingHint(DOWN, false).shown).not.toContain("-");
  });

  it("states no gain or loss for exactly zero", () => {
    const flat = aHolding(5, { cost_basis_cents: 1_000, gain_loss_cents: 0, gain_loss_percent: 0 });
    expect(holdingHint(flat, false).shown).toContain(`Cost basis $10.00 · ${MESSAGES.noGainOrLoss}`);
  });

  it("states a gain with no share when the cost basis was zero, never a NaN", () => {
    const free = aHolding(5, { cost_basis_cents: 0, gain_loss_cents: 1_000, gain_loss_percent: null });
    expect(holdingHint(free, false).shown).toContain("Cost basis $0.00 · A gain of $10.00");
    expect(holdingHint(free, false).shown).not.toMatch(/NaN|Infinity|\(/);
  });

  it("flags an old price, and says an absent cost basis is not entered, with no gain line", () => {
    expect(holdingHint(NO_COST, false).shown).toBe("Test Holding 3\n2.5 shares at $20.00 · Old price from Nov 1, 2026\nCost basis not entered".replace("Test Holding 3\n", ""));
  });

  it("says shares and price are not available instead of showing a zero", () => {
    expect(holdingHint(SYNCED, false).shown).toBe("Test Holding 4\nShares not available · Price not available\nCost basis not entered");
    const noPrice = aHolding(5, { quantity: "3.0000000000", price: null, price_as_of: null });
    expect(holdingHint(noPrice, false).shown).toContain("3 shares · Price not available");
    const noShares = aHolding(5, { quantity: null, price: "10.00000000" });
    expect(holdingHint(noShares, false).shown).toContain("Shares not available · Price $10.00");
  });

  it("keeps every share decimal and a fund price's sub-cent digits, printed and spoken", () => {
    const fund = aHolding(5, { ticker_symbol: null, name: null, quantity: "1234.5678900000", price: "10.12345000" });
    expect(holdingHint(fund, false).shown).toContain("1,234.56789 shares at $10.12345");
    expect(holdingHint(fund, false).spoken).toContain("1,234.56789 shares at 10.12345 dollars");
  });

  it("reads another currency as printed, since it has no spoken form here", () => {
    const euro = aHolding(5, { currency: "EUR", cost_basis_cents: 1_000, gain_loss_cents: -500, gain_loss_percent: -50 });
    expect(holdingHint(euro, false).spoken).toContain("€10.00");
    expect(holdingHint(euro, false).spoken).toContain("A loss of €5.00 (50.0 percent)");
  });
});

describe("totalsGainHint", () => {
  it("says a gain, a loss or none in words with the share, and nothing when it can't be told", () => {
    expect(totalsGainHint(42_500, 16.32)).toEqual({ shown: "A gain of 16.3%", spoken: "A gain of 16.3 percent" });
    expect(totalsGainHint(-100, -4)).toEqual({ shown: "A loss of 4.0%", spoken: "A loss of 4.0 percent" });
    expect(totalsGainHint(0, 0)).toEqual({ shown: MESSAGES.noGainOrLoss, spoken: MESSAGES.noGainOrLoss });
    expect(totalsGainHint(500, null)).toEqual({ shown: "A gain", spoken: "A gain" });
    expect(totalsGainHint(null, null)).toBeNull();
  });
});

describe("allocationHint", () => {
  it("states a share of the value shown, and nothing without one", () => {
    expect(allocationHint(85.37)).toEqual({ shown: "85.4% of the value shown", spoken: "85.4 percent of the value shown" });
    expect(allocationHint(0)).toEqual({ shown: "0.0% of the value shown", spoken: "0.0 percent of the value shown" });
    expect(allocationHint(null)).toBeNull();
  });
});

describe("spokenShare", () => {
  it("says a negative share as minus, never as a hyphen", () => {
    expect(MESSAGES.spokenShare(-5)).toBe("minus 5.0 percent");
    expect(MESSAGES.spokenShare(16.3)).toBe("16.3 percent");
  });
});
