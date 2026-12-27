import { describe, expect, it } from "vitest";
import type { FinancialAccount } from "../types/financial-account/financial-account";
import { financialAccountLabelMap } from "../utils/financialAccountLabelMap";

function account(id: string, name: string, mask: string | null): FinancialAccount {
  return { id, name, mask } as FinancialAccount;
}

describe("financialAccountLabelMap", () => {
  it("names each account the way a picker does, by id", () => {
    const labels = financialAccountLabelMap([account("a1", "Test Checking", "1111"), account("a2", "Test Card", null)]);
    expect(labels.get("a1")).toBe("Test Checking ··1111");
    expect(labels.get("a2")).toBe("Test Card");
  });

  it("has no entry for an account that isn't there", () => {
    expect(financialAccountLabelMap([]).get("a1")).toBeUndefined();
  });
});
