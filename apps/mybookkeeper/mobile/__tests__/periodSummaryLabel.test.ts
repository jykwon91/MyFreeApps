import { NO_FILTERS, TRANSACTION_PERIOD, TRANSACTION_VIEW } from "../src/constants/transactionFilters";
import { periodSummaryLabel } from "../src/features/transactions/transactionDisplay";
import type { TransactionFilters } from "../src/types/TransactionFilters";

const filters = (overrides: Partial<TransactionFilters>): TransactionFilters => ({ ...NO_FILTERS, ...overrides });

describe("periodSummaryLabel", () => {
  it("names nothing in the review queue, whatever dates are set", () => {
    expect(periodSummaryLabel(filters({ view: TRANSACTION_VIEW.REVIEW, month: "2026-03", period: TRANSACTION_PERIOD.THIS_YEAR }))).toBeNull();
  });

  it("names a month, ahead of the period", () => {
    expect(periodSummaryLabel(filters({ view: TRANSACTION_VIEW.ALL, month: "2026-03", period: TRANSACTION_PERIOD.THIS_YEAR }))).toBe("March 2026");
  });

  it("names a custom range by its two days", () => {
    const label = periodSummaryLabel(
      filters({ view: TRANSACTION_VIEW.ALL, month: null, period: TRANSACTION_PERIOD.CUSTOM, startDate: "2026-03-01", endDate: "2026-03-31" }),
    );
    expect(label).toMatch(/Mar.* 1, 2026 to Mar.* 31, 2026/);
  });

  it("names nothing for a custom range missing a day", () => {
    expect(periodSummaryLabel(filters({ view: TRANSACTION_VIEW.ALL, month: null, period: TRANSACTION_PERIOD.CUSTOM, startDate: "2026-03-01", endDate: null }))).toBeNull();
  });

  it.each([
    [TRANSACTION_PERIOD.THIS_MONTH, "This month"],
    [TRANSACTION_PERIOD.LAST_MONTH, "Last month"],
    [TRANSACTION_PERIOD.THIS_YEAR, "This year"],
    [TRANSACTION_PERIOD.LAST_YEAR, "Last year"],
  ])("names the %s period", (period, label) => {
    expect(periodSummaryLabel(filters({ view: TRANSACTION_VIEW.ALL, month: null, period }))).toBe(label);
  });

  it("names nothing for all time", () => {
    expect(periodSummaryLabel(filters({ view: TRANSACTION_VIEW.ALL, month: null, period: TRANSACTION_PERIOD.ALL }))).toBeNull();
  });
});
