import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { BrowserRouter } from "react-router-dom";
import { store } from "@/shared/store";
import PendingReceipts from "@/app/pages/PendingReceipts";
import type { PendingReceiptListResponse } from "@mybookkeeper/api-client/types/lease/pending-receipt-list-response";

vi.mock("@mybookkeeper/api-client/store/rentReceiptsApi", () => ({
  useListPendingReceiptPagesInfiniteQuery: vi.fn(),
  useDismissReceiptMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useGetReceiptAutoSendQuery: vi.fn(),
  useSetReceiptAutoSendMutation: vi.fn(),
}));

vi.mock("@/shared/hooks/useOrgRole", () => ({ useIsOrgAdmin: vi.fn(() => true) }));

vi.mock("@/app/features/receipts/SendReceiptDialog", () => ({
  default: ({ onClose }: { onClose: () => void }) => (
    <div data-testid="mock-send-receipt-dialog">
      <button onClick={() => onClose()}>Close dialog</button>
    </div>
  ),
}));

vi.mock("@platform/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@platform/ui")>()),
  showSuccess: vi.fn(),
  showError: vi.fn(),
}));

import {
  useDismissReceiptMutation,
  useGetReceiptAutoSendQuery,
  useListPendingReceiptPagesInfiniteQuery,
  useSetReceiptAutoSendMutation,
} from "@mybookkeeper/api-client/store/rentReceiptsApi";
import { useIsOrgAdmin } from "@/shared/hooks/useOrgRole";
import { showError, showSuccess } from "@platform/ui";
import { infiniteQueryData } from "@/test/rtk-infinite-query-data";
import { queryStatus } from "@/test/rtk-query-status";

const pendingResponse: PendingReceiptListResponse = {
  items: [
    {
      id: "receipt-1",
      transaction_id: "txn-123",
      applicant_id: "app-1",
      signed_lease_id: "lease-1",
      period_start_date: "2026-05-01",
      period_end_date: "2026-05-31",
      status: "pending",
      sent_at: null,
      sent_via_attachment_id: null,
      created_at: "2026-05-15T10:00:00Z",
      tenant_name: "Alice Johnson",
      amount: "1500.00",
      transaction_date: "2026-05-15",
      payer_name: "A JOHNSON",
      payment_method: "check",
      vendor: "Chase Bank",
      send_blocker: null,
      sent_from_other_gmail: null,
      auto_send_gave_up: false,
    },
  ],
  total: 1,
  has_more: false,
  pending_count: 1,
  gmail_state: "ready",
};

interface QueryState {
  data?: PendingReceiptListResponse;
  isLoading?: boolean;
  failed?: boolean;
  fetching?: boolean;
}

function mockQuery({ data, isLoading = false, failed = false, fetching = false }: QueryState) {
  vi.mocked(useListPendingReceiptPagesInfiniteQuery).mockReturnValue({
    ...infiniteQueryData(data),
    isLoading,
    ...queryStatus({ failed, fetching }),
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
    refetch: vi.fn(),
  } as unknown as ReturnType<typeof useListPendingReceiptPagesInfiniteQuery>);
}

function mockList(data: PendingReceiptListResponse) {
  mockQuery({ data });
}

function mockAutoSend(
  state: { enabled?: boolean; isLoading?: boolean; failed?: boolean; refetch?: ReturnType<typeof vi.fn>; save?: ReturnType<typeof vi.fn> } = {},
) {
  const { enabled = false, isLoading = false, failed = false, refetch = vi.fn(), save = vi.fn(() => ({ unwrap: () => Promise.resolve({ enabled: !enabled }) })) } = state;
  vi.mocked(useGetReceiptAutoSendQuery).mockReturnValue({
    data: isLoading || failed ? undefined : { enabled },
    isLoading,
    isError: failed,
    isFetching: false,
    refetch,
  } as unknown as ReturnType<typeof useGetReceiptAutoSendQuery>);
  vi.mocked(useSetReceiptAutoSendMutation).mockReturnValue([
    save,
    { isLoading: false },
  ] as unknown as ReturnType<typeof useSetReceiptAutoSendMutation>);
  return save;
}

function renderPage() {
  return render(
    <Provider store={store}>
      <BrowserRouter>
        <PendingReceipts />
      </BrowserRouter>
    </Provider>,
  );
}

describe("PendingReceipts page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useIsOrgAdmin).mockReturnValue(true);
    mockAutoSend();
  });

  it("shows skeleton while loading", () => {
    mockQuery({ isLoading: true, fetching: true });

    renderPage();
    expect(screen.getAllByTestId("pending-receipt-row-skeleton").length).toBeGreaterThan(0);
  });

  it("keeps the skeleton, with the auto-send card's place, until the setting has loaded too", () => {
    mockList(pendingResponse);
    mockAutoSend({ isLoading: true });

    renderPage();
    expect(screen.getByTestId("receipt-auto-send-card-skeleton")).toBeInTheDocument();
    expect(screen.queryByTestId("receipt-auto-send-card")).not.toBeInTheDocument();
  });

  it("shows empty state when no pending receipts", () => {
    mockList({ items: [], total: 0, has_more: false, pending_count: 0, gmail_state: "ready" });

    renderPage();
    expect(screen.getByText(/queue a receipt/i)).toBeInTheDocument();
  });

  it("shows pending receipt rows", () => {
    mockList(pendingResponse);

    renderPage();
    const row = screen.getByTestId("pending-receipt-row");
    expect(row).toHaveTextContent("Alice Johnson");
    expect(row).toHaveTextContent("$1,500.00");
    expect(row).toHaveTextContent("2026-05-01 – 2026-05-31");
    expect(row).toHaveTextContent("Received 2026-05-15");
    expect(screen.getByTestId("pending-receipt-dismiss-btn")).toBeInTheDocument();
    expect(screen.getByTestId("pending-receipt-send-btn")).toBeEnabled();
    expect(screen.queryByTestId("pending-receipt-blocker")).not.toBeInTheDocument();
    expect(screen.queryByTestId("pending-receipts-gmail-state")).not.toBeInTheDocument();
  });

  it("says why a receipt can't be sent and turns Send off for it", () => {
    mockList({
      ...pendingResponse,
      items: [{ ...pendingResponse.items[0], send_blocker: "no_lease" }],
    });

    renderPage();
    expect(screen.getByTestId("pending-receipt-blocker")).toHaveTextContent(/find a lease to save this receipt/i);
    expect(screen.getByTestId("pending-receipt-send-btn")).toBeDisabled();
    expect(screen.getByTestId("pending-receipt-dismiss-btn")).toBeEnabled();
  });

  it("says a teammate's tenant is theirs to send, naming the payer instead", () => {
    mockList({
      ...pendingResponse,
      items: [
        { ...pendingResponse.items[0], tenant_name: null, send_blocker: "tenant_of_other_member" },
      ],
    });

    renderPage();
    expect(screen.getByText("A JOHNSON")).toBeInTheDocument();
    expect(screen.getByTestId("pending-receipt-blocker")).toHaveTextContent(/only they can send/i);
    expect(screen.getByTestId("pending-receipt-send-btn")).toBeDisabled();
  });

  it("falls back to Tenant when there's no tenant or payer name", () => {
    mockList({
      ...pendingResponse,
      items: [{ ...pendingResponse.items[0], tenant_name: null, payer_name: null }],
    });

    renderPage();
    expect(screen.getByText("Tenant")).toBeInTheDocument();
  });

  it("turns every Send off while Gmail can't send, and links to Integrations", () => {
    mockList({ ...pendingResponse, gmail_state: "needs_send_permission" });

    renderPage();
    expect(screen.getByTestId("pending-receipts-gmail-state")).toHaveTextContent(/not allowed to send/i);
    expect(screen.getByRole("link", { name: "Open Integrations" })).toHaveAttribute("href", "/integrations");
    expect(screen.getByTestId("pending-receipt-send-btn")).toBeDisabled();
  });

  it("marks a send Gmail hasn't confirmed and hides Dismiss on it", () => {
    mockList({ ...pendingResponse, items: [{ ...pendingResponse.items[0], status: "sending" }] });

    renderPage();
    expect(screen.getByTestId("pending-receipt-confirming")).toHaveTextContent("Confirming with Gmail");
    expect(screen.queryByTestId("pending-receipt-dismiss-btn")).not.toBeInTheDocument();
    expect(screen.getByTestId("pending-receipt-send-btn")).toBeInTheDocument();
  });

  it("lets me dismiss, after confirming, a send through a Gmail account that isn't connected", async () => {
    const dismiss = vi.fn(() => ({ unwrap: () => Promise.resolve() }));
    vi.mocked(useDismissReceiptMutation).mockReturnValue([
      dismiss,
      { isLoading: false },
    ] as unknown as ReturnType<typeof useDismissReceiptMutation>);
    mockList({
      ...pendingResponse,
      items: [{ ...pendingResponse.items[0], status: "sending", sent_from_other_gmail: "old@gmail.com" }],
    });

    renderPage();
    expect(screen.getByTestId("pending-receipt-other-gmail")).toHaveTextContent("Can't check with Gmail");
    expect(screen.getByTestId("pending-receipt-other-gmail-note")).toHaveTextContent(/gone out from old@gmail\.com,/);
    expect(screen.queryByTestId("pending-receipt-confirming")).not.toBeInTheDocument();
    expect(screen.queryByTestId("pending-receipt-send-btn")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("pending-receipt-dismiss-btn"));
    expect(dismiss).not.toHaveBeenCalled();
    const confirm = await screen.findByRole("dialog", { name: "Dismiss this receipt?" });
    fireEvent.click(within(confirm).getByRole("button", { name: "Dismiss" }));
    await waitFor(() => expect(dismiss).toHaveBeenCalledWith({ transaction_id: "txn-123" }));
  });

  it("says automatic sending gave up on a receipt and still lets me send it myself", () => {
    mockList({
      ...pendingResponse,
      items: [{ ...pendingResponse.items[0], auto_send_gave_up: true }],
    });

    renderPage();
    expect(screen.getByTestId("pending-receipt-auto-send-gave-up")).toHaveTextContent(/stopped/);
    expect(screen.getByTestId("pending-receipt-send-btn")).toBeEnabled();
  });

  it("shows no gave-up note on a receipt automatic sending hasn't given up on", () => {
    mockList(pendingResponse);

    renderPage();
    expect(screen.queryByTestId("pending-receipt-auto-send-gave-up")).not.toBeInTheDocument();
  });

  it("shows no confirming pill on a pending row", () => {
    mockList(pendingResponse);

    renderPage();
    expect(screen.queryByTestId("pending-receipt-confirming")).not.toBeInTheDocument();
  });

  it("shows send dialog when Review & send is clicked", async () => {
    mockList(pendingResponse);

    renderPage();
    fireEvent.click(screen.getByTestId("pending-receipt-send-btn"));

    await waitFor(() => {
      expect(screen.getByTestId("mock-send-receipt-dialog")).toBeInTheDocument();
    });
  });

  it("shows error alert on fetch failure", () => {
    mockQuery({ failed: true });

    renderPage();
    expect(screen.getByText(/couldn't load your pending receipts/i)).toBeInTheDocument();
  });

  it("keeps the error, not the empty state, while Retry refetches", () => {
    mockQuery({ failed: true, fetching: true });

    renderPage();
    expect(screen.getByText(/couldn't load your pending receipts/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retrying..." })).toBeDisabled();
    expect(screen.queryByText(/I'll queue a receipt here/)).not.toBeInTheDocument();
  });

  it("counts every open receipt in the subtitle as waiting, not ready", () => {
    mockList(pendingResponse);

    renderPage();
    expect(screen.getByText("1 receipt waiting to send")).toBeInTheDocument();
  });

  describe("automatic sending", () => {
    it("says so, with a Retry, when the setting can't be loaded, and still shows the list", () => {
      const refetch = vi.fn();
      mockAutoSend({ failed: true, refetch });
      mockList(pendingResponse);

      renderPage();
      expect(screen.getByText("I couldn't load the automatic-sending setting.")).toBeInTheDocument();
      expect(screen.queryByRole("switch")).not.toBeInTheDocument();
      expect(screen.getByTestId("pending-receipt-row")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: /retry/i }));
      expect(refetch).toHaveBeenCalled();
    });

    it("is off to start with, and the switch turns it on with a toast", async () => {
      const save = mockAutoSend({ enabled: false });
      mockList(pendingResponse);

      renderPage();
      const control = screen.getByRole("switch", { name: "Send receipts automatically" });
      expect(control).toHaveAttribute("aria-checked", "false");
      expect(control).toHaveAccessibleDescription(/only covers payments attributed after you turn it on/i);

      fireEvent.click(control);

      await waitFor(() => expect(save).toHaveBeenCalledWith({ enabled: true }));
      await waitFor(() => expect(showSuccess).toHaveBeenCalledWith(expect.stringMatching(/send receipts automatically/i)));
    });

    it("turns it off with a toast that says new receipts will wait", async () => {
      const save = mockAutoSend({ enabled: true });
      mockList(pendingResponse);

      renderPage();
      fireEvent.click(screen.getByRole("switch", { name: "Send receipts automatically" }));

      await waitFor(() => expect(save).toHaveBeenCalledWith({ enabled: false }));
      await waitFor(() => expect(showSuccess).toHaveBeenCalledWith(expect.stringMatching(/will wait here/i)));
    });

    it("says so, and the switch stays where it was, when saving fails", async () => {
      const save = vi.fn(() => ({ unwrap: () => Promise.reject(new Error("boom")) }));
      mockAutoSend({ enabled: false, save });
      mockList(pendingResponse);

      renderPage();
      fireEvent.click(screen.getByRole("switch"));

      await waitFor(() => expect(showError).toHaveBeenCalledWith(expect.stringMatching(/couldn't update the setting/i)));
      expect(screen.getByRole("switch")).toHaveAttribute("aria-checked", "false");
    });

    it("lets a member who isn't an owner or admin read it but not change it", () => {
      vi.mocked(useIsOrgAdmin).mockReturnValue(false);
      const save = mockAutoSend({ enabled: true });
      mockList(pendingResponse);

      renderPage();
      const control = screen.getByRole("switch");
      expect(control).toHaveAttribute("aria-disabled", "true");
      expect(control).toHaveAttribute("aria-checked", "true");
      expect(screen.getByTestId("receipt-auto-send-admin-only")).toHaveTextContent(/only owners and admins/i);
      fireEvent.click(control);
      expect(save).not.toHaveBeenCalled();
    });

    it("tells the host the receipts will wait when Gmail can't send, only while it is on", () => {
      mockAutoSend({ enabled: true });
      mockList({ ...pendingResponse, gmail_state: "needs_reconnect" });
      const { unmount } = renderPage();
      expect(screen.getByTestId("receipt-auto-send-gmail-note")).toHaveTextContent(/retry every hour/i);
      unmount();

      mockAutoSend({ enabled: false });
      renderPage();
      expect(screen.queryByTestId("receipt-auto-send-gmail-note")).not.toBeInTheDocument();
    });

    it("explains the queue's remaining receipts and its empty state while it is on", () => {
      mockAutoSend({ enabled: true });
      mockList(pendingResponse);
      const { unmount } = renderPage();
      expect(screen.getByText(/waiting before you turned auto-send on/i)).toBeInTheDocument();
      unmount();

      mockList({ items: [], total: 0, has_more: false, pending_count: 0, gmail_state: "ready" });
      renderPage();
      expect(screen.getByText("Nothing waiting. New receipts go out automatically.")).toBeInTheDocument();
    });
  });
});
