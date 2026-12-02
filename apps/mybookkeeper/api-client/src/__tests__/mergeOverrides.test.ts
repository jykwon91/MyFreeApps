import { describe, expect, it } from "vitest";
import type { DuplicatePair } from "../types/transaction/DuplicatePair";
import type { DuplicateTransaction } from "../types/transaction/DuplicateTransaction";
import type { MergeableField } from "../types/transaction/MergeableField";
import type { MergeFieldSide } from "../types/transaction/MergeFieldSide";
import { mergeOverrides } from "../utils/mergeOverrides";

function aSide(overrides: Partial<DuplicateTransaction> = {}): DuplicateTransaction {
  return {
    id: "a",
    transaction_date: "2026-03-14",
    vendor: "Home Depot",
    description: null,
    amount: "100.00",
    transaction_type: "expense",
    category: "maintenance",
    property_id: null,
    property_splits: [],
    filed_by_person_at: null,
    transaction_scope: "rental",
    payment_method: null,
    channel: null,
    tags: [],
    status: "pending",
    source_document_id: null,
    source_file_name: null,
    is_manual: false,
    created_at: "2026-03-15T00:00:00Z",
    linked_document_ids: [],
    ...overrides,
  };
}

function aPair(a: DuplicateTransaction, b: DuplicateTransaction, overrides: Partial<DuplicatePair> = {}): DuplicatePair {
  return { id: "a_b", transaction_a: a, transaction_b: b, date_diff_days: 0, property_match: true, confidence: "high", ...overrides };
}

const SPLIT = [
  { property_id: "p1", amount: "60.00" },
  { property_id: "p2", amount: "40.00" },
];

function selections(property: MergeFieldSide): Record<MergeableField, MergeFieldSide> {
  return {
    transaction_date: "a",
    vendor: "a",
    description: "a",
    amount: "a",
    category: "a",
    property_id: property,
    payment_method: "a",
    channel: "a",
  };
}

describe("mergeOverrides", () => {
  const split = aSide({ id: "b", property_splits: SPLIT });
  const single = aSide({ property_id: "p3" });
  const pair = aPair(single, split, { default_property_side: "b" });

  it("sends the previewed property pick even when it is the server's default, so rows that changed since the dialog loaded cannot swap it", () => {
    expect(mergeOverrides(pair, selections("b"))).toHaveProperty("property_id", "b");
  });

  it("sends the property pick when the person chose the other row's placement", () => {
    expect(mergeOverrides(pair, selections("a"))).toHaveProperty("property_id", "a");
  });

  it("sends the pick whichever side the server prefers; the server decides whether it was by hand", () => {
    const serverPrefersA = aPair(single, split, { default_property_side: "a" });
    expect(mergeOverrides(serverPrefersA, selections("a"))).toHaveProperty("property_id", "a");
    expect(mergeOverrides(serverPrefersA, selections("b"))).toHaveProperty("property_id", "b");
  });

  it("leaves the property pick out when both rows are filed the same way", () => {
    const same = aPair(aSide({ property_id: "p1" }), aSide({ id: "b", property_id: "p1" }));
    expect(mergeOverrides(same, selections("b"))).not.toHaveProperty("property_id");
  });

  it("never sends a property pick for a personal survivor, which has none to take", () => {
    const personal = aPair(aSide({ transaction_scope: "personal", vendor: "A", description: "x" }), aSide({ id: "b", property_id: "p2" }), {
      default_property_side: "b",
    });
    expect(mergeOverrides(personal, selections("a"))).not.toHaveProperty("property_id");
  });

  it("always sends every other pick", () => {
    expect(mergeOverrides(pair, selections("b"))).toEqual({
      transaction_date: "a", vendor: "a", description: "a", amount: "a", category: "a", property_id: "b", payment_method: "a", channel: "a",
    });
  });

  it("sends every pick but the property when both rows are placed alike", () => {
    const same = aPair(aSide({ property_id: "p1" }), aSide({ id: "b", property_id: "p1" }));
    expect(mergeOverrides(same, selections("a"))).toEqual({
      transaction_date: "a", vendor: "a", description: "a", amount: "a", category: "a", payment_method: "a", channel: "a",
    });
  });
});
