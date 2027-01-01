import { describe, expect, it } from "vitest";
import { financialAccountProblemMessages } from "../constants/financialAccountFormText";
import { balanceTextToCents, financialAccountToFormValues } from "../utils/financialAccountForm";
import type { FinancialAccount } from "../types/financial-account/financial-account";

const account: FinancialAccount = {
  id: "a1",
  organization_id: "o1",
  user_id: "u1",
  name: "Test Account 1",
  institution_name: null,
  account_type: "checking",
  classification: "asset",
  mask: null,
  currency: "USD",
  current_balance_cents: -123456,
  balance_as_of: "2026-12-01",
  closed_on: null,
  mortgage_id: null,
  default_transaction_scope: "personal",
  plaid_item_id: null,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
};

describe("the account form on a comma keypad", () => {
  it("writes the balance with the keypad's own mark, so reading it back gives the same cents", () => {
    const values = financialAccountToFormValues(account, ",");
    expect(values.balanceDollars).toBe("-1234,56");
    expect(balanceTextToCents(values.balanceDollars, ",")).toBe(-123456);
  });

  it("keeps the website's dot by default", () => {
    expect(financialAccountToFormValues(account).balanceDollars).toBe("-1234.56");
  });

  it("gives its example amount in the keypad's mark", () => {
    expect(financialAccountProblemMessages(",").not_a_number).toContain("1234,56");
    expect(financialAccountProblemMessages(".").not_a_number).toContain("1234.56");
  });
});
