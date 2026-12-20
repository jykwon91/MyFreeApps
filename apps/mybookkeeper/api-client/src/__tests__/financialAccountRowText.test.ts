import { describe, expect, it } from "vitest";
import {
  financialAccountBalanceNote,
  financialAccountBalanceText,
  financialAccountDetails,
} from "../utils/financialAccountRowText";

describe("financial account row text", () => {
  it("names the type, the institution and whether it syncs from a bank", () => {
    expect(financialAccountDetails({ account_type: "checking", institution_name: "Chase", plaid_item_id: null })).toBe("Checking · Chase");
    expect(financialAccountDetails({ account_type: "credit_card", institution_name: "Chase", plaid_item_id: "p1" })).toBe(
      "Credit card · Chase · Synced from your bank",
    );
    expect(financialAccountDetails({ account_type: "loan", institution_name: null, plaid_item_id: null })).toBe("Loan");
  });

  it("shows the balance in the account's currency, or a dash when there is none", () => {
    expect(financialAccountBalanceText({ current_balance_cents: -2500, currency: "USD" })).toBe("-$25.00");
    expect(financialAccountBalanceText({ current_balance_cents: 10000, currency: "EUR" })).toBe("€100.00");
    expect(financialAccountBalanceText({ current_balance_cents: null, currency: "USD" })).toBe("—");
  });

  it("says since when the balance is true, that the account is closed, or that there is no balance", () => {
    expect(financialAccountBalanceNote({ closed_on: null, balance_as_of: "2026-12-18" })).toBe("as of Dec 18, 2026");
    expect(financialAccountBalanceNote({ closed_on: "2026-06-30", balance_as_of: "2026-12-18" })).toBe("Closed Jun 30, 2026");
    expect(financialAccountBalanceNote({ closed_on: null, balance_as_of: null })).toBe("No balance yet");
  });
});
