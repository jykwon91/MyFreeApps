import { describe, expect, it } from "vitest";
import type { DuplicateTransaction } from "../types/transaction/DuplicateTransaction";
import { placementKey, placementLabel } from "../utils/duplicatePlacement";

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

  it("reads a row from a server that sends no shares as its property, without throwing", () => {
    const { property_splits: _shares, ...old } = aSide({ property_id: "p1" });
    expect(placementLabel(old, nameOf)).toBe("Beach House");
  });
});

describe("placementKey", () => {
  it("is the property for a single row and the shares for a split, whatever order they arrive in", () => {
    expect(placementKey(aSide({ property_id: "p1" }))).toBe("p1");
    expect(placementKey(aSide({ property_splits: SPLIT }))).toBe(placementKey(aSide({ property_splits: [...SPLIT].reverse() })));
    expect(placementKey(aSide())).toBeNull();
  });

  it("reads a row from a server that sends no shares as its property, without throwing", () => {
    const { property_splits: _shares, ...old } = aSide({ property_id: "p2" });
    expect(placementKey(old)).toBe("p2");
  });
});
