import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DuplicateCard from "@/app/features/transactions/DuplicateCard";
import type { DuplicatePair } from "@mybookkeeper/api-client/types/transaction/DuplicatePair";
import type { DuplicateTransaction } from "@mybookkeeper/api-client/types/transaction/DuplicateTransaction";

const SPLIT_TEXT = "Split: Beach House 60% / City Loft 40%";
const propertyMap = new Map([
  ["p1", "Beach House"],
  ["p2", "City Loft"],
  ["p3", "Lake Cabin"],
]);

function aSide(overrides: Partial<DuplicateTransaction>): DuplicateTransaction {
  return {
    id: "txn-a",
    transaction_date: "2025-06-15",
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
    status: "approved",
    source_document_id: null,
    source_file_name: "invoice.pdf",
    is_manual: false,
    created_at: "2025-06-15T10:00:00Z",
    linked_document_ids: [],
    ...overrides,
  };
}

const pair: DuplicatePair = {
  id: "txn-a_txn-b",
  transaction_a: aSide({ property_id: "p3" }),
  transaction_b: aSide({
    id: "txn-b",
    source_file_name: "bank.csv",
    property_splits: [
      { property_id: "p1", amount: "60.00" },
      { property_id: "p2", amount: "40.00" },
    ],
  }),
  date_diff_days: 0,
  property_match: true,
  confidence: "high",
  default_property_side: "b",
};

function renderCard(onMerge = vi.fn().mockResolvedValue(undefined), card: DuplicatePair = pair) {
  render(<DuplicateCard pair={card} propertyMap={propertyMap} onMerge={onMerge} onDismiss={vi.fn()} />);
  return onMerge;
}

describe("DuplicateCard with a split row", () => {
  it("shows the split's shares where a single row shows its property", () => {
    renderCard();
    expect(screen.getByText(SPLIT_TEXT)).toBeInTheDocument();
    expect(screen.getByText("Lake Cabin")).toBeInTheDocument();
    expect(screen.queryByText("No property")).not.toBeInTheDocument();
  });

  it("offers the split as one choice for the property and previews it as the default", async () => {
    const user = userEvent.setup();
    renderCard();

    await user.click(screen.getByRole("button", { name: /^Merge$/ }));

    const property = within(screen.getByRole("radiogroup", { name: "Property" }));
    expect(property.getByText(SPLIT_TEXT)).toBeInTheDocument();
    expect(property.getByText("Lake Cabin")).toBeInTheDocument();
    expect(property.getAllByRole("radio")[1]).toHaveAttribute("aria-checked", "true");
    expect(screen.getAllByText(SPLIT_TEXT).length).toBeGreaterThanOrEqual(3);
  });

  it("sends the previewed property pick even when the person keeps the default, so a change to the rows meanwhile cannot swap it", async () => {
    const user = userEvent.setup();
    const onMerge = renderCard();

    await user.click(screen.getByRole("button", { name: /^Merge$/ }));
    await user.click(screen.getByRole("button", { name: /Confirm Merge/ }));

    expect(onMerge).toHaveBeenCalledTimes(1);
    expect(onMerge.mock.calls[0][3]).toHaveProperty("property_id", "b");
  });

  it("sends the pick naming the single property's row when the person chooses it over the split", async () => {
    const user = userEvent.setup();
    const onMerge = renderCard();

    await user.click(screen.getByRole("button", { name: /^Merge$/ }));
    await user.click(within(screen.getByRole("radiogroup", { name: "Property" })).getAllByRole("radio")[0]);
    expect(screen.getByText("Merged result preview")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Confirm Merge/ }));

    expect(onMerge.mock.calls[0][3]).toHaveProperty("property_id", "a");
  });

  it("previews the side the server says wins, not one the page works out itself", async () => {
    const user = userEvent.setup();
    renderCard(undefined, { ...pair, default_property_side: "a" });

    await user.click(screen.getByRole("button", { name: /^Merge$/ }));

    const property = within(screen.getByRole("radiogroup", { name: "Property" }));
    expect(property.getAllByRole("radio")[0]).toHaveAttribute("aria-checked", "true");
  });

  it("offers no property choice, and sends none, when the merged row is personal", async () => {
    const user = userEvent.setup();
    const personalPair: DuplicatePair = {
      ...pair,
      transaction_a: { ...pair.transaction_a, transaction_scope: "personal" },
    };
    const onMerge = renderCard(undefined, personalPair);

    await user.click(screen.getByRole("button", { name: /^Merge$/ }));
    expect(screen.queryByRole("radiogroup", { name: "Property" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Confirm Merge/ }));

    expect(onMerge.mock.calls[0][3]).not.toHaveProperty("property_id");
  });
});
