import { describe, expect, it } from "vitest";
import type { DuplicateTransaction } from "../types/transaction/DuplicateTransaction";
import type { MergeableField } from "../types/transaction/MergeableField";
import type { MergeFieldSide } from "../types/transaction/MergeFieldSide";
import { mergeOverrides, placementKey, placementLabel, preferredPlacementSide } from "../utils/duplicatePlacement";

const NAMES: Record<string, string> = { p1: "Beach House", p2: "City Loft", p3: "Lake Cabin" };
const nameOf = (id: string): string => NAMES[id] ?? "Unknown";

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

describe("placementLabel", () => {
  it("names a single property, and nothing for a row with no placement", () => {
    expect(placementLabel(aSide({ property_id: "p1" }), nameOf)).toBe("Beach House");
    expect(placementLabel(aSide(), nameOf)).toBeNull();
  });

  it("shows a split as each property's percentage of the amount", () => {
    expect(placementLabel(aSide({ property_splits: SPLIT }), nameOf)).toBe("Split: Beach House 60% / City Loft 40%");
  });

  it("keeps a tenth of a percent when the shares are uneven", () => {
    const thirds = [
      { property_id: "p1", amount: "33.34" },
      { property_id: "p2", amount: "33.33" },
      { property_id: "p3", amount: "33.33" },
    ];
    expect(placementLabel(aSide({ property_splits: thirds }), nameOf)).toBe(
      "Split: Beach House 33.3% / City Loft 33.3% / Lake Cabin 33.3%",
    );
  });

  it("names a share whose property was deleted", () => {
    const orphaned = [{ property_id: null, amount: "50.00" }, { property_id: "p2", amount: "50.00" }];
    expect(placementLabel(aSide({ property_splits: orphaned }), nameOf)).toBe("Split: Deleted property 50% / City Loft 50%");
  });
});

describe("placementKey", () => {
  it("is the property for a single row and the shares for a split, whatever order they arrive in", () => {
    expect(placementKey(aSide({ property_id: "p1" }))).toBe("p1");
    expect(placementKey(aSide({ property_splits: SPLIT }))).toBe(placementKey(aSide({ property_splits: [...SPLIT].reverse() })));
    expect(placementKey(aSide())).toBeNull();
  });
});

describe("preferredPlacementSide", () => {
  it("keeps side A on a tie", () => {
    expect(preferredPlacementSide(aSide({ property_id: "p1" }), aSide({ id: "b", property_id: "p2" }))).toBe("a");
    expect(preferredPlacementSide(aSide(), aSide({ id: "b" }))).toBe("a");
  });
});

describe("mergeOverrides", () => {
  const split = aSide({ id: "b", property_splits: SPLIT });
  const single = aSide({ property_id: "p3" });

  it("leaves the property pick out when it is the default, so a merge the person did not touch is not filed as theirs", () => {
    expect(mergeOverrides(single, split, selections("b"))).not.toHaveProperty("property_id");
  });

  it("sends the property pick when the person chose the other row's placement", () => {
    expect(mergeOverrides(single, split, selections("a"))).toHaveProperty("property_id", "a");
  });

  it("leaves the property pick out when both rows are filed the same way", () => {
    expect(mergeOverrides(aSide({ property_id: "p1" }), aSide({ id: "b", property_id: "p1" }), selections("b"))).not.toHaveProperty("property_id");
  });

  it("always sends every other pick", () => {
    expect(mergeOverrides(single, split, selections("b"))).toEqual({
      transaction_date: "a", vendor: "a", description: "a", amount: "a", category: "a", payment_method: "a", channel: "a",
    });
  });
});
