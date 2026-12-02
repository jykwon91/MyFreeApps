import { describe, expect, it } from "vitest";
import type { DuplicateTransaction } from "../types/transaction/DuplicateTransaction";
import { computeDefaults, computeSurvivingId, differingFields } from "../utils/mergeDefaults";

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

describe("differingFields", () => {
  it("lists only the fields the two sides disagree on", () => {
    expect(differingFields(aSide(), aSide({ id: "b", vendor: "Lowes", description: "Lumber" }))).toEqual(["vendor", "description"]);
  });

  it("skips a field both sides leave empty", () => {
    expect(differingFields(aSide(), aSide({ id: "b" }))).toEqual([]);
  });
});

describe("computeDefaults", () => {
  it("prefers the earlier date and the longer text", () => {
    const defaults = computeDefaults(aSide({ transaction_date: "2026-03-16", vendor: "HD" }), aSide({ id: "b", vendor: "Home Depot" }));
    expect(defaults.transaction_date).toBe("b");
    expect(defaults.vendor).toBe("b");
  });

  it("prefers a real category over uncategorized and a filled value over an empty one", () => {
    const defaults = computeDefaults(aSide({ category: "uncategorized", channel: null }), aSide({ id: "b", channel: "airbnb" }));
    expect(defaults.category).toBe("b");
    expect(defaults.channel).toBe("b");
  });

  it("keeps the first amount", () => {
    expect(computeDefaults(aSide({ amount: "1.00" }), aSide({ id: "b", amount: "2.00" })).amount).toBe("a");
  });

  it("treats a split as that row's placement, not as no property", () => {
    const split = aSide({ id: "b", property_id: null, property_splits: SHARES });
    const defaults = computeDefaults(aSide({ property_id: null }), split);
    expect(defaults.property_id).toBe("b");
    expect(computeDefaults(split, aSide({ id: "a", property_id: null })).property_id).toBe("a");
  });

  it("prefers a split over a single property, and a placement over none", () => {
    expect(computeDefaults(aSide(), aSide({ id: "b", property_id: null, property_splits: SHARES })).property_id).toBe("b");
    expect(computeDefaults(aSide({ property_id: null }), aSide({ id: "b" })).property_id).toBe("b");
  });

  it("prefers a placement a person filed, the later one when both were", () => {
    const early = "2026-05-01T00:00:00Z";
    const late = "2026-06-01T00:00:00Z";
    const filedSingle = aSide({ id: "b", filed_by_person_at: late });
    const ruleSplit = aSide({ property_id: null, property_splits: SHARES });
    expect(computeDefaults(ruleSplit, filedSingle).property_id).toBe("b");
    const earlyFiledSplit = aSide({ property_id: null, property_splits: SHARES, filed_by_person_at: early });
    expect(computeDefaults(earlyFiledSplit, filedSingle).property_id).toBe("b");
    expect(computeDefaults(aSide({ filed_by_person_at: late }), aSide({ id: "b", property_id: null, property_splits: SHARES, filed_by_person_at: early })).property_id).toBe("a");
  });
});

describe("differingFields with a split", () => {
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
});

describe("computeSurvivingId", () => {
  it("survives the side with more filled fields, the first on a tie", () => {
    expect(computeSurvivingId(aSide(), aSide({ id: "b", channel: "airbnb" }))).toBe("b");
    expect(computeSurvivingId(aSide(), aSide({ id: "b" }))).toBe("a");
  });
});
