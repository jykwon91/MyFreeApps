import { describe, expect, it } from "vitest";
import { cantDeletePropertyReason, PROPERTY_HAS_TAX_RECORDS_CODE } from "../constants/propertyDelete";
import { propertyDeleteRefusal } from "../utils/propertyDeleteRefusal";

const refused = { status: 409, data: { detail: { code: PROPERTY_HAS_TAX_RECORDS_CODE, transaction_count: 3 } } };

describe("propertyDeleteRefusal", () => {
  it("reads how many transactions the property has", () => {
    expect(propertyDeleteRefusal(refused)).toEqual({ transactionCount: 3, recomputeClears: false });
  });

  it("is null for any other failure", () => {
    expect(propertyDeleteRefusal({ status: 409, data: { detail: "Something else" } })).toBeNull();
    expect(propertyDeleteRefusal({ ...refused, status: 500 })).toBeNull();
    expect(propertyDeleteRefusal(undefined)).toBeNull();
  });
});

const held = (transactionCount: number, recomputeClears = false) => ({ transactionCount, recomputeClears });

describe("cantDeletePropertyReason", () => {
  it("offers deactivating an active property", () => {
    expect(cantDeletePropertyReason(held(1), true)).toContain("It has 1 transaction.");
    expect(cantDeletePropertyReason(held(2), true)).toContain("Deactivate it instead");
  });

  it("blames the tax form when there are no transactions", () => {
    expect(cantDeletePropertyReason(held(0), true)).toContain("It has figures on a tax form");
    expect(cantDeletePropertyReason(held(0), true)).not.toContain("transaction");
  });

  it("says to recalculate only when that would clear the figures", () => {
    expect(cantDeletePropertyReason(held(0, true), true)).toContain("recalculate the tax return and try again");
    expect(cantDeletePropertyReason(held(0), true)).not.toContain("recalculate");
  });

  it("doesn't offer it for one already deactivated", () => {
    expect(cantDeletePropertyReason(held(2), false)).not.toContain("Deactivate it instead");
  });
});
