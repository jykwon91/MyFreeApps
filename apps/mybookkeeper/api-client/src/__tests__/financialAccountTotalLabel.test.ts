import { describe, expect, it } from "vitest";
import { financialAccountTotalLabel } from "../utils/financialAccountTotalLabel";

describe("financialAccountTotalLabel", () => {
  it("names the currency only when there is more than one", () => {
    expect(financialAccountTotalLabel("Accounts balance", "USD", false)).toBe("Accounts balance");
    expect(financialAccountTotalLabel("Accounts balance", "EUR", true)).toBe("Accounts balance (EUR)");
  });
});
