import { describe, expect, it } from "vitest";
import type { DuplicateTransaction } from "../types/transaction/DuplicateTransaction";
import { bankRecordNote } from "../utils/bankRecord";
import { bankRecordSide, computeDefaults, differingFields } from "../utils/mergeDefaults";

function side(overrides: Partial<DuplicateTransaction> = {}): DuplicateTransaction {
  return {
    id: "a",
    transaction_date: "2026-11-12",
    vendor: "Sample Plumbing",
    description: null,
    amount: "480.00",
    transaction_type: "expense",
    category: "maintenance",
    property_id: null,
    payment_method: null,
    channel: null,
    tags: [],
    status: "approved",
    source_document_id: null,
    source_file_name: null,
    is_manual: false,
    created_at: "2026-11-12T00:00:00Z",
    linked_document_ids: [],
    ...overrides,
  };
}

const BANK = side({ id: "b", transaction_date: "2026-11-16", amount: "500.00", is_bank_linked: true });

describe("bank record", () => {
  it("leaves two document records to be chosen between", () => {
    const other = side({ id: "b", amount: "500.00" });

    expect(bankRecordSide(side(), other)).toBeNull();
    expect(bankRecordNote(side(), other)).toBeNull();
    expect(differingFields(side(), other)).toContain("amount");
  });

  it("offers no choice of amount or date, and takes the bank's", () => {
    const pair = { id: "a_b", transaction_a: side(), transaction_b: BANK, date_diff_days: 4, property_match: true, confidence: "high" };

    expect(bankRecordSide(side(), BANK)).toBe("b");
    expect(differingFields(side(), BANK)).toEqual([]);
    expect(computeDefaults(pair)).toMatchObject({ amount: "b", transaction_date: "b" });
    expect(bankRecordNote(side(), BANK)).toBe(
      "The amount and date come from the bank: $500.00 on Nov 16, 2026. The record you keep takes them.",
    );
  });

  it("names the surviving record's values when both came from the bank", () => {
    const first = side({ is_bank_linked: true });

    expect(bankRecordSide(first, BANK)).toBe("a");
    expect(bankRecordNote(first, BANK)).toContain("A merge keeps $480.00 on Nov 12, 2026.");
  });
});
