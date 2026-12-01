import { infiniteQueryData } from "@/test/rtk-infinite-query-data";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { BrowserRouter } from "react-router-dom";
import { store } from "@/shared/store";
import Transactions from "@/app/pages/Transactions";
import type { Transaction } from "@mybookkeeper/api-client/types/transaction/transaction";
import type { Property } from "@mybookkeeper/api-client/types/property/property";

const mockTransactions: Transaction[] = [
  {
    id: "txn-1",
    organization_id: "org-1",
    user_id: "user-1",
    property_id: "prop-1",
    extraction_id: null,
    vendor_id: null,
    transaction_date: "2025-03-01",
    tax_year: 2025,
    sub_category: null,
    usage_quantity: null,
    usage_unit: null,
    service_period_start: null,
    service_period_end: null,
    vendor: "Home Depot",
    description: "Plumbing supplies",
    amount: "250.00",
    transaction_type: "expense",
    category: "repairs",
    tags: ["maintenance"],
    tax_relevant: true,
    schedule_e_line: null,
    is_capital_improvement: false,
    placed_in_service_date: null,
    channel: null,
    address: null,
    payment_method: null,
    status: "pending",
    review_fields: null,
    reconciled: false,
    reconciled_at: null,
    is_manual: false,
    deleted_at: null,
    created_at: "2025-03-01T00:00:00Z",
    updated_at: "2025-03-01T00:00:00Z",
    source_document_id: null,
    source_file_name: null,
    linked_document_ids: [],
    external_id: null,
    external_source: null,
    is_pending: false,
    activity_id: null,
    account_id: null,
    transfer_to_account_id: null,
    review_reason: null,
    applicant_id: null,
    attribution_source: null,
    payer_name: null,
    transaction_scope: "rental",
    spending_category_id: null,
    property_splits: [],
  },
  {
    id: "txn-2",
    organization_id: "org-1",
    user_id: "user-1",
    property_id: "prop-1",
    extraction_id: null,
    vendor_id: null,
    transaction_date: "2025-03-05",
    tax_year: 2025,
    sub_category: null,
    usage_quantity: null,
    usage_unit: null,
    service_period_start: null,
    service_period_end: null,
    vendor: "Tenant Rent",
    description: "March rent",
    amount: "1500.00",
    transaction_type: "income",
    category: "rental_revenue",
    tags: [],
    tax_relevant: true,
    schedule_e_line: null,
    is_capital_improvement: false,
    placed_in_service_date: null,
    channel: null,
    address: null,
    payment_method: null,
    status: "approved",
    review_fields: null,
    reconciled: false,
    reconciled_at: null,
    is_manual: false,
    deleted_at: null,
    created_at: "2025-03-05T00:00:00Z",
    updated_at: "2025-03-05T00:00:00Z",
    source_document_id: null,
    source_file_name: null,
    linked_document_ids: [],
    external_id: null,
    external_source: null,
    is_pending: false,
    activity_id: null,
    account_id: null,
    transfer_to_account_id: null,
    review_reason: null,
    applicant_id: null,
    attribution_source: null,
    payer_name: null,
    transaction_scope: "rental",
    spending_category_id: null,
    property_splits: [],
  },
];

const mockProperties: Property[] = [
  {
    id: "prop-1",
    name: "Beach House",
    address: "123 Ocean Dr",
    classification: "investment",
    type: "short_term",
    is_active: true,
    activity_periods: [],
    created_at: "2024-01-01T00:00:00Z",
  },
];

vi.mock("@mybookkeeper/api-client/store/transactionsApi", () => ({
  useGetTransactionPageQuery: vi.fn(),
  useListTransactionCategoriesQuery: vi.fn(() => ({ data: ["maintenance", "rental_revenue"] })),
  useLazyListTransactionSelectionQuery: vi.fn(() => [vi.fn(), { data: undefined }]),
  useGetDuplicatesQuery: vi.fn(() => ({ data: { pairs: [], total: 0 }, isLoading: false })),
  useCreateTransactionMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useBulkApproveTransactionsMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useBulkDeleteTransactionsMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useBulkSetCapitalImprovementMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useUpdateTransactionMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useDeleteTransactionMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useKeepDuplicateMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useDismissDuplicateMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useMergeDuplicatesMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
}));

vi.mock("@mybookkeeper/api-client/store/propertiesApi", () => ({
  useGetPropertiesQuery: vi.fn(() => ({
    data: mockProperties,
    isLoading: false,
  })),
}));

vi.mock("@mybookkeeper/api-client/store/financialAccountsApi", async () => {
  const { EMPTY_FINANCIAL_ACCOUNTS_QUERY } = await import("@/test/empty-financial-accounts");
  return { useListFinancialAccountsQuery: () => EMPTY_FINANCIAL_ACCOUNTS_QUERY };
});

vi.mock("@mybookkeeper/api-client/store/applicantsApi", () => ({
  useListTenantPagesInfiniteQuery: vi.fn(() => ({
    ...infiniteQueryData({ items: [], total: 0, has_more: false }),
    isLoading: false,
    isFetching: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
    isError: false,
    refetch: vi.fn(),
  })),
  useGetApplicantByIdQuery: vi.fn(() => ({ currentData: undefined })),
}));

vi.mock("@mybookkeeper/api-client/store/attributionApi", () => ({
  useGetAttributionReviewQueueQuery: vi.fn(() => ({
    data: { items: [], total: 0, pending_count: 0 },
    isLoading: false,
  })),
  useConfirmAttributionReviewMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useRejectAttributionReviewMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useAttributeTransactionManuallyMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useGetPropertyPnlQuery: vi.fn(() => ({ data: undefined, isLoading: false })),
}));

vi.mock("@/shared/utils/download", () => ({
  downloadFile: vi.fn(),
}));

vi.mock("@/shared/hooks/useOrgRole", () => ({
  useCanWrite: vi.fn(() => true),
}));

import {
  useGetTransactionPageQuery,
  useUpdateTransactionMutation,
  useBulkApproveTransactionsMutation,
} from "@mybookkeeper/api-client/store/transactionsApi";
import { useCanWrite } from "@/shared/hooks/useOrgRole";
import { downloadFile } from "@/shared/utils/download";
import { queryData } from "@/test/rtk-query-data";

function mockPage(rows: Transaction[], isLoading = false) {
  vi.mocked(useGetTransactionPageQuery).mockReturnValue({
    ...queryData(isLoading ? undefined : { items: rows, total: rows.length, has_more: false }),
    isLoading,
    isFetching: isLoading,
  } as unknown as ReturnType<typeof useGetTransactionPageQuery>);
}

function lastPageRequest() {
  return vi.mocked(useGetTransactionPageQuery).mock.lastCall?.[0];
}

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <Provider store={store}>
      <BrowserRouter>{ui}</BrowserRouter>
    </Provider>,
  );
}

describe("Transactions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPage(mockTransactions, false);
    vi.mocked(useCanWrite).mockReturnValue(true);
  });

  it("renders the page title", () => {
    renderWithProviders(<Transactions />);

    expect(screen.getByRole("heading", { name: "Transactions" })).toBeInTheDocument();
  });

  it("renders Add Transaction button", () => {
    renderWithProviders(<Transactions />);

    expect(screen.getByText("Add Transaction")).toBeInTheDocument();
  });

  it("renders Export dropdown button", () => {
    renderWithProviders(<Transactions />);

    expect(screen.getByText("Export")).toBeInTheDocument();
  });

  it("renders Import button", () => {
    renderWithProviders(<Transactions />);

    expect(screen.getByText("Import")).toBeInTheDocument();
  });

  it("shows export options when Export is clicked", async () => {
    const user = userEvent.setup();
    renderWithProviders(<Transactions />);

    await user.click(screen.getByText("Export"));

    expect(screen.getByText("Export CSV")).toBeInTheDocument();
    expect(screen.getByText("Export PDF")).toBeInTheDocument();
  });

  it("exports with the same filters and order the list is showing", async () => {
    const user = userEvent.setup();
    renderWithProviders(<Transactions />);

    await user.type(screen.getByLabelText("Filter by vendor"), "Depot");
    await user.click(screen.getByText("Export"));
    await user.click(screen.getByText("Export CSV"));

    expect(downloadFile).toHaveBeenCalledWith(
      "/exports/transactions/csv?vendor=Depot&sort=transaction_date%3Adesc",
      "transactions.csv",
    );
  });

  it("renders transaction data in the table", () => {
    renderWithProviders(<Transactions />);

    // Vendor names appear in the desktop table cell + mobile card view, hence getAllByText.
    expect(screen.getAllByText("Home Depot").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Tenant Rent").length).toBeGreaterThan(0);
  });

  it("filters the Tax column to the rows left out of the tax report", async () => {
    const user = userEvent.setup();
    renderWithProviders(<Transactions />);

    await user.click(screen.getByLabelText("Filter tax_relevant"));
    expect(screen.getByRole("checkbox", { name: "Yes" })).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: "No" }));

    // The server applies the filter, so the page is asked for again with it.
    expect(lastPageRequest()).toMatchObject({ tax_relevant: false, offset: 0 });
  });

  it("renders filter bar with select elements", () => {
    renderWithProviders(<Transactions />);

    const selects = screen.getAllByRole("combobox");
    expect(selects.length).toBeGreaterThanOrEqual(1);
  });

  it("renders checkboxes for bulk selection", () => {
    renderWithProviders(<Transactions />);

    const checkboxes = screen.getAllByRole("checkbox");
    expect(checkboxes.length).toBeGreaterThanOrEqual(1);
  });

  it("shows bulk bar when a checkbox is selected", async () => {
    const user = userEvent.setup();
    renderWithProviders(<Transactions />);

    const checkboxes = screen.getAllByRole("checkbox");
    await user.click(checkboxes[1]);

    expect(screen.getByText(/selected/i)).toBeInTheDocument();
  });

  it("opens manual entry form when Add Transaction is clicked", async () => {
    const user = userEvent.setup();
    renderWithProviders(<Transactions />);

    await user.click(screen.getByText("Add Transaction"));

    expect(screen.getByText("New Transaction")).toBeInTheDocument();
  });

  it("renders Vendor Rules button", () => {
    renderWithProviders(<Transactions />);

    const vendorRulesBtn = screen.getByText("Vendor Rules").closest("button");
    expect(vendorRulesBtn).toBeInTheDocument();
  });

  it("shows skeleton loader when loading", () => {
    mockPage([], true);

    const { container } = renderWithProviders(<Transactions />);

    const skeletons = container.querySelectorAll(".animate-pulse");
    expect(skeletons.length).toBeGreaterThanOrEqual(1);
  });
});

describe("Transactions — viewer role", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPage(mockTransactions, false);
    vi.mocked(useCanWrite).mockReturnValue(false);
  });

  afterEach(() => {
    localStorage.removeItem("txn-info-dismissed");
  });

  it("hides Add Transaction button for viewer", () => {
    renderWithProviders(<Transactions />);

    const addBtn = screen.getByTitle("You have read-only access");
    expect(addBtn).toBeDisabled();
  });

  it("hides Import button for viewer", () => {
    renderWithProviders(<Transactions />);

    expect(screen.queryByText("Import")).not.toBeInTheDocument();
  });

  it("hides Vendor Rules button for viewer", () => {
    renderWithProviders(<Transactions />);

    expect(screen.queryByText("Vendor Rules")).not.toBeInTheDocument();
  });

  it("still shows Export dropdown for viewer", () => {
    renderWithProviders(<Transactions />);

    expect(screen.getByText("Export")).toBeInTheDocument();
  });
});

describe("Transactions — approve affordance for unverified rows", () => {
  // Reproduces the reported bug: an Unverified payment with a property assigned
  // had no way to be approved (the inline ✓ and bulk Approve both skipped the
  // "unverified" status), so it never reached the dashboard.
  const unverifiedWithProperty: Transaction = {
    ...mockTransactions[1],
    id: "txn-unverified",
    vendor: "Zelle",
    status: "unverified",
    property_id: "prop-1",
  };
  const unverifiedNoProperty: Transaction = {
    ...unverifiedWithProperty,
    id: "txn-unverified-np",
    property_id: null,
  };

  const personalNoProperty: Transaction = {
    ...unverifiedNoProperty,
    id: "txn-personal-np",
    transaction_scope: "personal",
    tax_relevant: false,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useCanWrite).mockReturnValue(true);
  });

  it("shows the inline Approve button for an unverified row that has a property", () => {
    mockPage([unverifiedWithProperty], false);

    renderWithProviders(<Transactions />);

    expect(screen.getAllByTitle("Approve").length).toBeGreaterThan(0);
  });

  it("does not show the inline Approve button for an unverified row with no property", () => {
    mockPage([unverifiedNoProperty], false);

    renderWithProviders(<Transactions />);

    expect(screen.queryByTitle("Approve")).toBeNull();
  });

  it("approves an unverified row to status 'approved' when the inline button is clicked", async () => {
    const user = userEvent.setup();
    const updateTrigger = vi.fn(() => ({ unwrap: () => Promise.resolve({}) }));
    mockPage([unverifiedWithProperty], false);
    vi.mocked(useUpdateTransactionMutation).mockReturnValue([
      updateTrigger,
      { isLoading: false },
    ] as unknown as ReturnType<typeof useUpdateTransactionMutation>);

    renderWithProviders(<Transactions />);

    await user.click(screen.getAllByTitle("Approve")[0]);

    expect(updateTrigger).toHaveBeenCalledWith({
      id: "txn-unverified",
      data: { status: "approved" },
    });
  });

  it("bulk-approves a selected unverified row with a property", async () => {
    const user = userEvent.setup();
    const bulkTrigger = vi.fn(() => ({
      unwrap: () => Promise.resolve({ approved: 1, skipped: 0 }),
    }));
    mockPage([unverifiedWithProperty], false);
    vi.mocked(useBulkApproveTransactionsMutation).mockReturnValue([
      bulkTrigger,
      { isLoading: false },
    ] as unknown as ReturnType<typeof useBulkApproveTransactionsMutation>);

    renderWithProviders(<Transactions />);

    // Select the row, then click the bulk-bar Approve (visible text — distinct
    // from the icon-only inline ✓ which exposes its label via `title`).
    await user.click(screen.getAllByRole("checkbox")[1]);
    await user.click(screen.getByText("Approve"));

    expect(bulkTrigger).toHaveBeenCalledWith(["txn-unverified"]);
  });

  it("shows the inline Approve button for personal spending with no property", () => {
    mockPage([personalNoProperty], false);

    renderWithProviders(<Transactions />);

    expect(screen.getAllByTitle("Approve").length).toBeGreaterThan(0);
  });

  it("bulk-approves selected personal spending that has no property", async () => {
    const user = userEvent.setup();
    const bulkTrigger = vi.fn(() => ({
      unwrap: () => Promise.resolve({ approved: 1, skipped: 0 }),
    }));
    mockPage([personalNoProperty], false);
    vi.mocked(useBulkApproveTransactionsMutation).mockReturnValue([
      bulkTrigger,
      { isLoading: false },
    ] as unknown as ReturnType<typeof useBulkApproveTransactionsMutation>);

    renderWithProviders(<Transactions />);

    await user.click(screen.getAllByRole("checkbox")[1]);
    await user.click(screen.getByText("Approve"));

    expect(bulkTrigger).toHaveBeenCalledWith(["txn-personal-np"]);
  });
});
