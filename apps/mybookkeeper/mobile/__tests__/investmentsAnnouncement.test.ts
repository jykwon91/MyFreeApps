import { INVESTMENTS_SCREEN_MESSAGES as MESSAGES } from "../src/constants/investments";
import { investmentsAnnouncement } from "../src/features/investments/investmentsAnnouncement";
import { aHolding, aHoldingList } from "../test-support/investmentsServer";

const VALUED = aHoldingList().holdings.slice(0, 3);

describe("investmentsAnnouncement", () => {
  it("says that holdings without a value are not counted when only some have one", () => {
    expect(investmentsAnnouncement("Test Account 1", aHoldingList())).toBe(`Test Account 1, value 3,075 dollars, ${MESSAGES.announceValuePartial}, up 425 dollars`);
  });

  it("says the value isn't available, not zero dollars, when no holding has one", () => {
    const unknown = aHolding(1, { value_cents: null, cost_basis_cents: null, gain_loss_cents: null, gain_loss_percent: null });
    const list = aHoldingList({ holdings: [unknown], allocation: [], totals: { value_cents: 0, known_value_cents: null, unpriced_count: 1, cost_basis_cents: null, gain_loss_cents: null, gain_loss_percent: null } });
    expect(investmentsAnnouncement("Test Account 1", list)).toBe("Test Account 1, value not available");
  });

  it("says holdings without a value aren't counted when the server reports unpriced holdings", () => {
    expect(investmentsAnnouncement("Test Account 1", aHoldingList())).toBe("Test Account 1, value 3,075 dollars, holdings without a value aren't counted, up 425 dollars");
  });

  it("names the account, what its holdings are worth and how they have done, from the server's totals", () => {
    expect(investmentsAnnouncement("Test Account 1", aHoldingList({ holdings: VALUED, totals: { ...aHoldingList().totals, unpriced_count: 0 } }))).toBe("Test Account 1, value 3,075 dollars, up 425 dollars");
    expect(investmentsAnnouncement("Test Account 1", aHoldingList({ holdings: VALUED, totals: { value_cents: 50_000, known_value_cents: 50_000, unpriced_count: 0, cost_basis_cents: 60_000, gain_loss_cents: -10_000, gain_loss_percent: -16.67 } }))).toBe(
      "Test Account 1, value 500 dollars, down 100 dollars",
    );
    expect(investmentsAnnouncement("Test Account 1", aHoldingList({ holdings: VALUED, totals: { value_cents: 50_000, known_value_cents: 50_000, unpriced_count: 0, cost_basis_cents: 50_000, gain_loss_cents: 0, gain_loss_percent: 0 } }))).toBe(
      `Test Account 1, value 500 dollars, ${MESSAGES.announceFlat}`,
    );
  });

  it("says no more than the totals card does when the server has no gain or loss", () => {
    expect(investmentsAnnouncement("All accounts", aHoldingList({ holdings: VALUED, totals: { value_cents: 50_000, known_value_cents: 50_000, unpriced_count: 0, cost_basis_cents: null, gain_loss_cents: null, gain_loss_percent: null } }))).toBe("All accounts, value 500 dollars");
  });

  it("reads a negative value as a minus in words", () => {
    expect(investmentsAnnouncement("All accounts", aHoldingList({ holdings: VALUED, totals: { value_cents: -25_000, known_value_cents: -25_000, unpriced_count: 0, cost_basis_cents: null, gain_loss_cents: null, gain_loss_percent: null } }))).toBe("All accounts, value minus 250 dollars");
  });

  it("says there are no holdings, or that it couldn't load", () => {
    expect(investmentsAnnouncement("Test Account 1", aHoldingList({ holdings: [] }))).toBe(MESSAGES.announceNoHoldings("Test Account 1"));
    expect(investmentsAnnouncement("Test Account 1", undefined)).toBe(MESSAGES.announceCouldntLoad("Test Account 1"));
  });
});
