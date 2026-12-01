import { describe, it, expect } from "vitest";
import { TRANSACTION_SCOPE_CHOICES } from "../constants/transactionScopes";
import { needsPropertyToApprove, propertyFor, showsProperty, showsCapitalImprovement, showsSpendingCategory, showsTaxRelevant, spendingCategoryFor, taxRelevantFor } from "../utils/transactionScopeRules";

describe("transactionScopeRules", () => {
  it("lists the scopes in the order the website's form does", () => {
    expect(TRANSACTION_SCOPE_CHOICES).toEqual([
      { value: "rental", label: "Rental" },
      { value: "business", label: "Business" },
      { value: "personal", label: "Personal" },
    ]);
  });

  it("asks for a property to approve on rental and business rows, never on personal spending", () => {
    expect(needsPropertyToApprove("rental")).toBe(true);
    expect(needsPropertyToApprove("business")).toBe(true);
    expect(needsPropertyToApprove("personal")).toBe(false);
  });

  it("offers the property picker except on personal spending", () => {
    expect(showsProperty("rental")).toBe(true);
    expect(showsProperty("business")).toBe(true);
    expect(showsProperty("personal")).toBe(false);
  });

  it("keeps the picked property on a rental or business transaction and drops it on a personal one", () => {
    expect(propertyFor("rental", "p1")).toBe("p1");
    expect(propertyFor("business", "p1")).toBe("p1");
    expect(propertyFor("rental", "")).toBeNull();
    expect(propertyFor("rental", null)).toBeNull();
    expect(propertyFor("personal", "p1")).toBeNull();
  });

  it("offers a spending category only on a personal transaction", () => {
    expect(showsSpendingCategory("personal")).toBe(true);
    expect(showsSpendingCategory("rental")).toBe(false);
    expect(showsSpendingCategory("business")).toBe(false);
  });

  it("keeps the picked category on a personal transaction and drops it on any other", () => {
    expect(spendingCategoryFor("personal", "c1")).toBe("c1");
    expect(spendingCategoryFor("personal", null)).toBeNull();
    expect(spendingCategoryFor("personal", "")).toBeNull();
    expect(spendingCategoryFor("rental", "c1")).toBeNull();
    expect(spendingCategoryFor("business", "c1")).toBeNull();
  });

  it("offers the tax switch except for transfers and personal spending", () => {
    expect(showsTaxRelevant("expense", "rental")).toBe(true);
    expect(showsTaxRelevant("income", "business")).toBe(true);
    expect(showsTaxRelevant("transfer", "rental")).toBe(false);
    expect(showsTaxRelevant("expense", "personal")).toBe(false);
  });

  it("offers capital improvement only for a non-personal expense", () => {
    expect(showsCapitalImprovement("expense", "rental")).toBe(true);
    expect(showsCapitalImprovement("expense", "personal")).toBe(false);
    expect(showsCapitalImprovement("income", "rental")).toBe(false);
    expect(showsCapitalImprovement("transfer", "business")).toBe(false);
  });

  it("sends tax-relevant off wherever the switch isn't offered", () => {
    expect(taxRelevantFor("expense", "rental", true)).toBe(true);
    expect(taxRelevantFor("expense", "personal", true)).toBe(false);
    expect(taxRelevantFor("transfer", "rental", true)).toBe(false);
  });
});
