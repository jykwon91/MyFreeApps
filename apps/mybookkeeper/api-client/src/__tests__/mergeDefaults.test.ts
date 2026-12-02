import { describe, expect, it } from "vitest";
import type { DuplicatePair } from "../types/transaction/DuplicatePair";
import type { DuplicateTransaction } from "../types/transaction/DuplicateTransaction";
import { computeDefaults, computeSurvivingId, defaultPropertySide, differingFields } from "../utils/mergeDefaults";

const SHARES = [
  { property_id: "p1", amount: "60.00" },
  { property_id: "p2", amount: "40.00" },
];

function aSide(overrides: Partial<DuplicateTransaction> = {}): DuplicateTransaction {
  return {
    id: "a",
    transaction_date: "2026-03-14",
    vendor: "Home Depot",
    description: null,
    amount: "84.20",
    transaction_type: "expense",
    category: "maintenance",
    property_id: "p1",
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

describe("differingFields", () => {
  it("lists only the fields the two sides disagree on", () => {
    expect(differingFields(aSide(), aSide({ id: "b", vendor: "Lowes", description: "Lumber" }))).toEqual(["vendor", "description"]);
  });

  it("skips a field both sides leave empty", () => {
    expect(differingFields(aSide(), aSide({ id: "b" }))).toEqual([]);
  });

  it("lists the property when one side is split and the other is not", () => {
    expect(differingFields(aSide({ property_id: null }), aSide({ id: "b", property_id: null, property_splits: SHARES }))).toEqual(["property_id"]);
  });

  it("lists the property when two splits differ in their shares", () => {
    const other = [{ property_id: "p1", amount: "70.00" }, { property_id: "p2", amount: "30.00" }];
    expect(differingFields(aSide({ property_id: null, property_splits: SHARES }), aSide({ id: "b", property_id: null, property_splits: other }))).toEqual(["property_id"]);
  });

  it("skips the property when both sides carry the same split", () => {
    expect(differingFields(aSide({ property_id: null, property_splits: SHARES }), aSide({ id: "b", property_id: null, property_splits: [...SHARES].reverse() }))).toEqual([]);
  });

  it("leaves the property out when the merged row will be personal, which has none", () => {
    const personal = aSide({ transaction_scope: "personal", property_id: null, vendor: "A", description: "x" });
    const rental = aSide({ id: "b", property_id: "p2", vendor: "B" });
    expect(computeSurvivingId(personal, rental)).toBe("a");
    expect(differingFields(personal, rental)).toEqual(["vendor", "description"]);
  });

  it("still offers the property when the personal row is not the one that survives", () => {
    const personal = aSide({ transaction_scope: "personal", property_id: null });
    const rental = aSide({ id: "b", property_id: "p2", channel: "airbnb" });
    expect(computeSurvivingId(personal, rental)).toBe("b");
    expect(differingFields(personal, rental)).toEqual(["property_id", "channel"]);
  });

  it("copes with a server that sends no shares, filing mark or scope", () => {
    const old = (id: string, propertyId: string | null): DuplicateTransaction => {
      const { property_splits: _shares, filed_by_person_at: _filed, transaction_scope: _scope, ...rest } = aSide({ id, property_id: propertyId });
      return rest;
    };
    expect(differingFields(old("a", "p1"), old("b", "p2"))).toEqual(["property_id"]);
    expect(differingFields(old("a", null), old("b", null))).toEqual([]);
  });
});

describe("computeDefaults", () => {
  it("prefers the earlier date and the longer text", () => {
    const defaults = computeDefaults(aPair(aSide({ transaction_date: "2026-03-16", vendor: "HD" }), aSide({ id: "b", vendor: "Home Depot" })));
    expect(defaults.transaction_date).toBe("b");
    expect(defaults.vendor).toBe("b");
  });

  it("prefers a real category over uncategorized and a filled value over an empty one", () => {
    const defaults = computeDefaults(aPair(aSide({ category: "uncategorized", channel: null }), aSide({ id: "b", channel: "airbnb" })));
    expect(defaults.category).toBe("b");
    expect(defaults.channel).toBe("b");
  });

  it("keeps the first amount", () => {
    expect(computeDefaults(aPair(aSide({ amount: "1.00" }), aSide({ id: "b", amount: "2.00" }))).amount).toBe("a");
  });

  it("takes the property side the server chose, a split's shares included", () => {
    const split = aSide({ id: "b", property_id: null, property_splits: SHARES });
    expect(computeDefaults(aPair(aSide(), split, { default_property_side: "b" })).property_id).toBe("b");
    expect(computeDefaults(aPair(aSide(), split, { default_property_side: "a" })).property_id).toBe("a");
  });

  it("reads a server that names no default as side A", () => {
    const pair = aPair(aSide(), aSide({ id: "b", property_id: "p2" }));
    expect(defaultPropertySide(pair)).toBe("a");
    expect(computeDefaults(pair).property_id).toBe("a");
  });
});

describe("computeSurvivingId", () => {
  it("survives the side with more filled fields, the first on a tie", () => {
    expect(computeSurvivingId(aSide(), aSide({ id: "b", channel: "airbnb" }))).toBe("b");
    expect(computeSurvivingId(aSide(), aSide({ id: "b" }))).toBe("a");
  });
});
