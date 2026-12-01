import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { store } from "@/shared/store";
import TransactionPanel from "@/app/features/transactions/TransactionPanel";
import ManualEntryForm from "@/app/features/transactions/ManualEntryForm";
import type { Property } from "@mybookkeeper/api-client/types/property/property";
import type { Transaction } from "@mybookkeeper/api-client/types/transaction/transaction";

vi.mock("@mybookkeeper/api-client/store/financialAccountsApi", async () => {
  const { EMPTY_FINANCIAL_ACCOUNTS_QUERY } = await import("@/test/empty-financial-accounts");
  return { useListFinancialAccountsQuery: () => EMPTY_FINANCIAL_ACCOUNTS_QUERY };
});

vi.mock("@mybookkeeper/api-client/store/spendingCategoriesApi", () => ({
  useListSpendingCategoriesQuery: () => ({ data: [], isLoading: false }),
}));

const updateUnwrap = vi.fn();
const updateTransaction = vi.fn(() => ({ unwrap: updateUnwrap }));
const createUnwrap = vi.fn();
const createTransaction = vi.fn(() => ({ unwrap: createUnwrap }));

vi.mock("@mybookkeeper/api-client/store/transactionsApi", () => ({
  useUpdateTransactionMutation: () => [updateTransaction, { isLoading: false }],
  useDeleteTransactionMutation: () => [vi.fn(), { isLoading: false }],
  useSetPropertySplitMutation: () => [vi.fn(), { isLoading: false }],
  useRemovePropertySplitMutation: () => [vi.fn(), { isLoading: false }],
  useCreateTransactionMutation: () => [createTransaction, { isLoading: false }],
}));

vi.mock("@mybookkeeper/api-client/store/vendorsApi", async () => {
  const { EMPTY_VENDOR_PAGES } = await import("@/test/empty-vendor-pages");
  return {
    useListVendorPagesInfiniteQuery: () => EMPTY_VENDOR_PAGES,
    useGetVendorByIdQuery: () => ({ currentData: undefined }),
  };
});

vi.mock("@platform/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@platform/ui")>()),
  showError: vi.fn(),
}));

const PROPERTY = { id: "11111111-1111-1111-1111-111111111111", name: "Beach House", is_active: true } as unknown as Property;

const RENTAL_ROW = {
  id: "00000000-0000-0000-0000-000000000001",
  vendor: "Home Depot",
  vendor_id: null,
  description: null,
  amount: "500.00",
  transaction_type: "expense",
  category: "maintenance",
  property_id: null,
  property_splits: [],
  tax_relevant: false,
  is_capital_improvement: false,
  payment_method: null,
  channel: null,
  transaction_date: "2024-06-15",
  tax_year: 2024,
  status: "pending",
  is_manual: false,
  created_at: "2024-06-15T00:00:00Z",
  applicant_id: null,
  attribution_source: null,
  tags: [],
  transaction_scope: "rental",
  spending_category_id: null,
} as unknown as Transaction;

const PERSONAL_ROW = { ...RENTAL_ROW, transaction_scope: "personal" } as unknown as Transaction;

function renderPanel(txn: Transaction) {
  render(
    <Provider store={store}>
      <TransactionPanel transaction={txn} properties={[PROPERTY]} onClose={vi.fn()} />
    </Provider>,
  );
}

function renderManual() {
  render(
    <Provider store={store}>
      <ManualEntryForm properties={[PROPERTY]} onClose={vi.fn()} onSuccess={vi.fn()} />
    </Provider>,
  );
}

function lastUpdate(): Record<string, unknown> {
  const calls = updateTransaction.mock.calls as unknown as [{ data: Record<string, unknown> }][];
  return calls[calls.length - 1][0].data;
}

function lastCreate(): Record<string, unknown> {
  const calls = createTransaction.mock.calls as unknown as [Record<string, unknown>][];
  return calls[calls.length - 1][0];
}

beforeEach(() => {
  vi.clearAllMocks();
  updateUnwrap.mockResolvedValue({ retroactive_count: 0 });
  createUnwrap.mockResolvedValue({});
});

describe("editing a transaction: personal spending has no property", () => {
  it("offers the property picker on a rental row", async () => {
    renderPanel(RENTAL_ROW);
    expect(await screen.findByRole("combobox", { name: "Property" })).toBeInTheDocument();
  });

  it("hides the property picker on a personal row", async () => {
    renderPanel(PERSONAL_ROW);
    await screen.findByRole("textbox", { name: "Vendor" });
    expect(screen.queryByRole("combobox", { name: "Property" })).not.toBeInTheDocument();
  });

  it("hides the picker when the scope is switched to personal, and shows it again on the way back", async () => {
    renderPanel(RENTAL_ROW);
    await userEvent.selectOptions(await screen.findByRole("combobox", { name: "Scope" }), "personal");
    expect(screen.queryByRole("combobox", { name: "Property" })).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Scope" }), "business");
    expect(screen.getByRole("combobox", { name: "Property" })).toBeInTheDocument();
  });

  it("drops a property picked before the scope became personal from what is saved", async () => {
    renderPanel(RENTAL_ROW);
    await userEvent.selectOptions(await screen.findByRole("combobox", { name: "Property" }), PROPERTY.id);
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Scope" }), "personal");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(updateTransaction).toHaveBeenCalled());
    expect(lastUpdate()).toMatchObject({ transaction_scope: "personal", property_id: null });
  });

  it("still sends the property picked on a rental row", async () => {
    renderPanel(RENTAL_ROW);
    await userEvent.selectOptions(await screen.findByRole("combobox", { name: "Property" }), PROPERTY.id);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(updateTransaction).toHaveBeenCalled());
    expect(lastUpdate()).toEqual({ property_id: PROPERTY.id });
  });
});

describe("adding a transaction by hand: personal spending has no property", () => {
  async function fillAmount() {
    await userEvent.type(await screen.findByRole("spinbutton", { name: "Amount" }), "12.50");
  }

  it("offers the property picker for a rental, and sends the pick", async () => {
    renderManual();
    await fillAmount();
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Property" }), PROPERTY.id);
    await userEvent.click(screen.getByRole("button", { name: "Create Transaction" }));

    await waitFor(() => expect(createTransaction).toHaveBeenCalled());
    expect(lastCreate()).toMatchObject({ transaction_scope: "rental", property_id: PROPERTY.id });
  });

  it("hides the picker for a personal transaction", async () => {
    renderManual();
    await userEvent.selectOptions(await screen.findByRole("combobox", { name: "Scope" }), "personal");
    expect(screen.queryByRole("combobox", { name: "Property" })).not.toBeInTheDocument();
  });

  it("sends no property when the scope becomes personal after one was picked", async () => {
    renderManual();
    await fillAmount();
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Property" }), PROPERTY.id);
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Scope" }), "personal");
    await userEvent.click(screen.getByRole("button", { name: "Create Transaction" }));

    await waitFor(() => expect(createTransaction).toHaveBeenCalled());
    expect(lastCreate()).toMatchObject({ transaction_scope: "personal", property_id: null });
  });
});
