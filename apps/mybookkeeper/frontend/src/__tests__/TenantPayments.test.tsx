import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { store } from "@/shared/store";
import TenantPayments from "@/app/features/applicants/TenantPayments";
import type { RentLedgerResponse } from "@mybookkeeper/api-client/types/rent/rent-ledger-response";
import type { Transaction } from "@mybookkeeper/api-client/types/transaction/transaction";

const mockListTransactions = vi.fn();
const mockGetLedger = vi.fn();
const mockKeep = vi.fn();
const mockCountToward = vi.fn();
const mockShowSuccess = vi.fn();
const mockShowError = vi.fn();
let mockCanWrite = true;
let mockKeepIsLoading = false;

vi.mock("@mybookkeeper/api-client/store/transactionsApi", () => ({
  useListTransactionsQuery: (...args: unknown[]) => mockListTransactions(...args),
}));

vi.mock("@mybookkeeper/api-client/store/rentLedgerApi", () => ({
  useGetRentLedgerQuery: (...args: unknown[]) => mockGetLedger(...args),
  useKeepRentOverpaymentMutation: () => [mockKeep, { isLoading: mockKeepIsLoading }],
  useCountRentOverpaymentTowardLaterRentMutation: () => [mockCountToward, { isLoading: false }],
}));

vi.mock("@/shared/hooks/useOrgRole", () => ({
  useCanWrite: () => mockCanWrite,
}));

vi.mock("@platform/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@platform/ui")>()),
  showSuccess: (...args: unknown[]) => mockShowSuccess(...args),
  showError: (...args: unknown[]) => mockShowError(...args),
}));

vi.mock("@/app/features/documents/DocumentViewer", () => ({
  default: () => null,
}));

function txn(overrides: Partial<Transaction>): Transaction {
  return {
    id: "txn-1",
    amount: "375.00",
    transaction_date: "2026-08-03",
    transaction_type: "income",
    category: "rental_revenue",
    payer_name: "Sonu",
    vendor: null,
    attribution_source: "matched",
    status: "approved",
    source_document_id: null,
    ...overrides,
  } as Transaction;
}

const LEDGER: RentLedgerResponse = {
  applicant_id: "app-1",
  as_of: "2026-08-20",
  schedules: [],
  charges: [],
  payments: [
    {
      transaction_id: "txn-1",
      paid_on: "2026-08-03",
      amount: "375.00",
      payer_name: "Sonu",
      payment_method: null,
      unapplied: "0.00",
      applied_to: ["August 2026"],
      keeps_overpayment: false,
      overpaid: "0.00",
      keep_choice_outdated: false,
      keepable_overpayment: "0.00",
    },
    {
      transaction_id: "txn-2",
      paid_on: "2026-08-31",
      amount: "375.00",
      payer_name: "Sonu",
      payment_method: null,
      unapplied: "375.00",
      applied_to: [],
      keeps_overpayment: false,
      overpaid: "0.00",
      keep_choice_outdated: false,
      keepable_overpayment: "0.00",
    },
  ],
  current_period: null,
  total_charged: "1500.00",
  total_paid: "750.00",
  kept_overpayment: "0.00",
  balance: "750.00",
  unapplied_credit: "375.00",
};

function renderPanel() {
  return render(
    <Provider store={store}>
      <TenantPayments applicantId="app-1" />
    </Provider>,
  );
}

function unwrapsTo(result: Promise<void>) {
  return () => ({ unwrap: () => result });
}

/** The $680 payment that spills $21.94 past a prorated October: not kept,
 *  kept, or kept and since edited to $700 (so $41.94 is offered again). */
function spillingLedger(state: "none" | "applied" | "outdated"): RentLedgerResponse {
  const kept = state === "applied";
  return {
    ...LEDGER,
    payments: [
      {
        ...LEDGER.payments[0],
        amount: state === "outdated" ? "700.00" : "680.00",
        applied_to: kept ? ["Oct 15 – Oct 31, 2026"] : ["Oct 15 – Oct 31, 2026", "November 2026"],
        keeps_overpayment: state !== "none",
        overpaid: kept ? "21.94" : "0.00",
        keep_choice_outdated: state === "outdated",
        keepable_overpayment: { none: "21.94", applied: "0.00", outdated: "41.94" }[state],
      },
    ],
  };
}

describe("TenantPayments", () => {
  beforeEach(() => {
    mockCanWrite = true;
    mockKeepIsLoading = false;
    mockKeep.mockReset();
    mockCountToward.mockReset();
    mockShowSuccess.mockReset();
    mockShowError.mockReset();
    mockListTransactions.mockReset();
    mockGetLedger.mockReset();
    mockGetLedger.mockReturnValue({ data: LEDGER });
    mockListTransactions.mockReturnValue({
      data: [
        txn({ id: "txn-1" }),
        txn({ id: "txn-2", transaction_date: "2026-08-31" }),
        txn({ id: "txn-3", category: "security_deposit", amount: "500.00" }),
      ],
      isLoading: false,
    });
  });

  it("annotates a rent payment with the period it settled", () => {
    renderPanel();
    const annotations = screen.getAllByTestId("payment-row-rent-applied");
    expect(annotations[0]).toHaveTextContent("Applied to August 2026");
  });

  it("renders the payment's own date, not the day before it", () => {
    // A plain YYYY-MM-DD parsed as UTC renders a day early west of Greenwich,
    // which would show an August 31 payment as August 30 directly above a line
    // saying it settled August. Guard the boundary date specifically.
    renderPanel();
    expect(screen.getByText("Aug 31, 2026")).toBeInTheDocument();
  });

  it("calls out a payment that no charge has consumed as credit", () => {
    renderPanel();
    const annotations = screen.getAllByTestId("payment-row-rent-applied");
    expect(annotations[1]).toHaveTextContent("Held as credit");
  });

  it("leaves a deposit unannotated, since it settles no rent", () => {
    renderPanel();
    // Three payments listed, but only the two rent ones carry an annotation.
    expect(screen.getAllByTestId("payment-row-rent-applied")).toHaveLength(2);
    expect(screen.getByText("$500.00")).toBeInTheDocument();
  });

  it("still lists payments when the ledger is unavailable", () => {
    mockGetLedger.mockReturnValue({ data: undefined });
    renderPanel();
    expect(screen.getByTestId("tenant-payments-list")).toBeInTheDocument();
    expect(
      screen.queryByTestId("payment-row-rent-applied"),
    ).not.toBeInTheDocument();
  });

  it("leaves a payment still awaiting review out of the total, but keeps it listed", () => {
    mockListTransactions.mockReturnValue({
      data: [
        txn({ id: "txn-1", amount: "1200.00" }),
        txn({ id: "txn-2", amount: "1200.00", status: "pending" }),
      ],
      isLoading: false,
    });
    renderPanel();
    expect(screen.getByText("Total received: $1,200.00")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("adds the total in whole cents", () => {
    mockListTransactions.mockReturnValue({
      data: [txn({ id: "txn-1", amount: "0.10" }), txn({ id: "txn-2", amount: "0.20" })],
      isLoading: false,
    });
    renderPanel();
    expect(screen.getByText("Total received: $0.30")).toBeInTheDocument();
  });

  it("offers no overpayment choice where it would change nothing", () => {
    renderPanel();
    expect(screen.queryByTestId("rent-keep-overpayment-button")).not.toBeInTheDocument();
    expect(screen.queryByTestId("rent-count-overpayment-button")).not.toBeInTheDocument();
  });

  it("keeps a spilling payment's extra and confirms it", async () => {
    mockGetLedger.mockReturnValue({ data: spillingLedger("none") });
    mockKeep.mockImplementation(unwrapsTo(Promise.resolve()));
    renderPanel();

    const button = screen.getByTestId("rent-keep-overpayment-button");
    expect(button).toHaveTextContent("Keep $21.94 as overpayment");
    fireEvent.click(button);

    expect(mockKeep).toHaveBeenCalledWith({
      transactionId: "txn-1",
      applicantId: "app-1",
      keptAmount: "21.94",
    });
    await waitFor(() =>
      expect(mockShowSuccess).toHaveBeenCalledWith(
        "Kept the extra as an overpayment. Later rent stays owed in full.",
      ),
    );
  });

  it("shows the button busy while the choice saves", () => {
    mockGetLedger.mockReturnValue({ data: spillingLedger("none") });
    mockKeepIsLoading = true;
    renderPanel();
    const button = screen.getByTestId("rent-keep-overpayment-button");
    expect(button).toBeDisabled();
    expect(button).toHaveTextContent("Saving...");
  });

  it("says so when keeping the extra fails", async () => {
    mockGetLedger.mockReturnValue({ data: spillingLedger("none") });
    mockKeep.mockImplementation(unwrapsTo(Promise.reject(new Error("500"))));
    renderPanel();

    fireEvent.click(screen.getByTestId("rent-keep-overpayment-button"));

    await waitFor(() =>
      expect(mockShowError).toHaveBeenCalledWith("Couldn't change that payment. Please try again."),
    );
  });

  it("passes on the reason the server refused the amount", async () => {
    mockGetLedger.mockReturnValue({ data: spillingLedger("none") });
    const refused = {
      status: 409,
      data: { detail: "This payment's extra has changed. Refresh and try again." },
    };
    mockKeep.mockImplementation(unwrapsTo(Promise.reject(refused)));
    renderPanel();

    fireEvent.click(screen.getByTestId("rent-keep-overpayment-button"));

    await waitFor(() =>
      expect(mockShowError).toHaveBeenCalledWith(
        "This payment's extra has changed. Refresh and try again.",
      ),
    );
  });

  it("shows a choice on hold after the payment changed, with keep again and undo", () => {
    mockGetLedger.mockReturnValue({ data: spillingLedger("outdated") });
    mockKeep.mockImplementation(unwrapsTo(Promise.resolve()));
    renderPanel();

    expect(screen.getAllByTestId("payment-row-rent-applied")[0]).toHaveTextContent(
      "Applied to Oct 15 – Oct 31, 2026 and November 2026 · Kept overpayment on hold: this payment's amount changed",
    );
    expect(screen.getByTestId("rent-count-overpayment-button")).toHaveTextContent(
      "Count it toward later rent",
    );
    const again = screen.getByTestId("rent-keep-overpayment-button");
    expect(again).toHaveTextContent("Keep $41.94 again");
    fireEvent.click(again);
    expect(mockKeep).toHaveBeenCalledWith({
      transactionId: "txn-1",
      applicantId: "app-1",
      keptAmount: "41.94",
    });
  });

  it("still offers undo for a choice on hold with nothing left to keep", () => {
    const ledger = spillingLedger("outdated");
    ledger.payments[0] = { ...ledger.payments[0], keepable_overpayment: "0.00" };
    mockGetLedger.mockReturnValue({ data: ledger });
    renderPanel();

    expect(screen.getByTestId("rent-count-overpayment-button")).toBeInTheDocument();
    expect(screen.queryByTestId("rent-keep-overpayment-button")).not.toBeInTheDocument();
  });

  it("names a kept overpayment and offers to count it toward later rent", async () => {
    mockGetLedger.mockReturnValue({ data: spillingLedger("applied") });
    mockCountToward.mockImplementation(unwrapsTo(Promise.resolve()));
    renderPanel();

    expect(screen.getAllByTestId("payment-row-rent-applied")[0]).toHaveTextContent(
      "Applied to Oct 15 – Oct 31, 2026 · $21.94 kept as overpayment",
    );
    fireEvent.click(screen.getByTestId("rent-count-overpayment-button"));

    expect(mockCountToward).toHaveBeenCalledWith({ transactionId: "txn-1", applicantId: "app-1" });
    await waitFor(() =>
      expect(mockShowSuccess).toHaveBeenCalledWith("The extra now counts toward later rent."),
    );
  });

  it("hides the choice from a view-only member", () => {
    mockCanWrite = false;
    mockGetLedger.mockReturnValue({ data: spillingLedger("none") });
    renderPanel();
    expect(screen.queryByTestId("rent-keep-overpayment-button")).not.toBeInTheDocument();
  });

  it("shows the skeleton while transactions load", () => {
    mockListTransactions.mockReturnValue({ data: undefined, isLoading: true });
    renderPanel();
    expect(screen.queryByTestId("tenant-payments-list")).not.toBeInTheDocument();
  });
});
