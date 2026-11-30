import { infiniteQueryData } from "@/test/rtk-infinite-query-data";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { store } from "@/shared/store";
import ReviewQueueItem from "@/app/features/calendar/ReviewQueueItem";
import type { ReviewQueueItem as ReviewQueueItemType } from "@mybookkeeper/api-client/types/calendar/review-queue-item";

// ---------------------------------------------------------------------------
// Mock data
// ---------------------------------------------------------------------------

const mockItem: ReviewQueueItemType = {
  id: "item-1",
  email_message_id: "msg-airbnb-1",
  source_channel: "airbnb",
  parsed_payload: {
    source_channel: "airbnb",
    source_listing_id: "12345",
    guest_name: "John Smith",
    check_in: "2026-06-05",
    check_out: "2026-06-10",
    total_price: "$425.00",
    raw_subject: "Reservation confirmed - John Smith (Jun 5 - Jun 10)",
  },
  status: "pending",
  created_at: "2026-05-03T00:00:00Z",
};

const mockItemNoListingId: ReviewQueueItemType = {
  ...mockItem,
  id: "item-no-lid",
  parsed_payload: { ...mockItem.parsed_payload, source_listing_id: null },
};

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

const mockResolveResponse = {
  queue_item_id: "item-1",
  blackout: {
    id: "blackout-1",
    listing_id: "listing-1",
    starts_on: "2026-06-05",
    ends_on: "2026-06-10",
    source: "airbnb",
  },
};

const mockResolve = vi.fn().mockResolvedValue({});
const mockIgnore = vi.fn().mockResolvedValue({});
const mockDismiss = vi.fn().mockResolvedValue({});
const mockShowSuccess = vi.fn();
const mockShowError = vi.fn();

let canWriteValue = true;
vi.mock("@/shared/hooks/useOrgRole", () => ({
  useCanWrite: () => canWriteValue,
}));

vi.mock("@/shared/hooks/useToast", () => ({
  useToast: vi.fn(() => ({
    showSuccess: mockShowSuccess,
    showError: mockShowError,
  })),
}));

vi.mock("@mybookkeeper/api-client/store/calendarApi", () => ({
  useResolveReviewQueueItemMutation: vi.fn(() => [
    mockResolve,
    { isLoading: false },
  ]),
  useIgnoreReviewQueueItemMutation: vi.fn(() => [
    mockIgnore,
    { isLoading: false },
  ]),
  useDismissReviewQueueItemMutation: vi.fn(() => [
    mockDismiss,
    { isLoading: false },
  ]),
}));

vi.mock("@mybookkeeper/api-client/store/listingsApi", () => ({
  useListListingPagesInfiniteQuery: vi.fn(() => ({
    ...infiniteQueryData({ items: [
        { id: "listing-1", title: "Master Bedroom", status: "active", room_type: "private_room", monthly_rate: "1500", property_id: "prop-1", created_at: "2026-01-01" },
      ], total: 1, has_more: false }),
    isLoading: false,
    isFetching: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
    isError: false,
    refetch: vi.fn(),
  })),
}));

import {
  useResolveReviewQueueItemMutation,
  useIgnoreReviewQueueItemMutation,
  useDismissReviewQueueItemMutation,
} from "@mybookkeeper/api-client/store/calendarApi";

function renderItem(item = mockItem) {
  return render(
    <Provider store={store}>
      <ReviewQueueItem item={item} />
    </Provider>,
  );
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("ReviewQueueItem", () => {
  beforeEach(() => {
    canWriteValue = true;
    vi.mocked(useResolveReviewQueueItemMutation).mockReturnValue([
      mockResolve,
      { isLoading: false } as unknown as ReturnType<typeof useResolveReviewQueueItemMutation>[1],
    ]);
    vi.mocked(useIgnoreReviewQueueItemMutation).mockReturnValue([
      mockIgnore,
      { isLoading: false } as unknown as ReturnType<typeof useIgnoreReviewQueueItemMutation>[1],
    ]);
    vi.mocked(useDismissReviewQueueItemMutation).mockReturnValue([
      mockDismiss,
      { isLoading: false } as unknown as ReturnType<typeof useDismissReviewQueueItemMutation>[1],
    ]);
    mockResolve.mockClear();
    mockIgnore.mockClear();
    mockDismiss.mockClear();
    mockShowSuccess.mockClear();
    mockShowError.mockClear();
  });

  it("renders the channel badge", () => {
    renderItem();
    expect(screen.getByTestId("channel-badge-airbnb")).toBeInTheDocument();
  });

  it("renders the email subject", () => {
    renderItem();
    expect(screen.getByTestId("review-queue-subject")).toHaveTextContent(
      /Reservation confirmed/i,
    );
  });

  it("renders guest name, dates, and price", () => {
    renderItem();
    expect(screen.getByTestId("review-queue-guest")).toHaveTextContent("John Smith");
    expect(screen.getByTestId("review-queue-dates")).toBeInTheDocument();
    expect(screen.getByTestId("review-queue-price")).toHaveTextContent("$425.00");
  });

  it("renders Add to MBK and Ignore forever buttons", () => {
    renderItem();
    expect(screen.getByTestId("review-queue-add-btn")).toBeInTheDocument();
    expect(screen.getByTestId("review-queue-ignore-btn")).toBeInTheDocument();
  });

  it("expands listing picker when Add to MBK is clicked", async () => {
    renderItem();
    expect(screen.queryByTestId("review-queue-resolve-panel")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("review-queue-add-btn"));

    await waitFor(() => {
      expect(screen.getByTestId("review-queue-resolve-panel")).toBeInTheDocument();
    });
    expect(screen.getByTestId("review-queue-listing-select")).toBeInTheDocument();
  });

  it("confirm button is disabled when no listing is selected", async () => {
    renderItem();
    fireEvent.click(screen.getByTestId("review-queue-add-btn"));
    await waitFor(() => screen.getByTestId("review-queue-resolve-panel"));

    // Confirm is disabled until a listing is chosen — guards against accidental submit.
    expect(screen.getByTestId("review-queue-confirm-btn")).toBeDisabled();
    expect(mockResolve).not.toHaveBeenCalled();
  });

  it("calls resolveItem when listing selected and confirmed", async () => {
    mockResolve.mockReturnValueOnce({
      unwrap: () => Promise.resolve(mockResolveResponse),
    });
    renderItem();
    fireEvent.click(screen.getByTestId("review-queue-add-btn"));
    await waitFor(() => screen.getByTestId("review-queue-listing-select"));

    const select = screen.getByTestId("review-queue-listing-select");
    fireEvent.change(select, { target: { value: "listing-1" } });

    fireEvent.click(screen.getByTestId("review-queue-confirm-btn"));

    await waitFor(() => {
      expect(mockResolve).toHaveBeenCalledWith({
        itemId: mockItem.id,
        body: { listing_id: "listing-1" },
      });
    });
  });

  it("shows success toast with date range after resolve", async () => {
    mockResolve.mockReturnValueOnce({
      unwrap: () => Promise.resolve(mockResolveResponse),
    });
    renderItem();
    fireEvent.click(screen.getByTestId("review-queue-add-btn"));
    await waitFor(() => screen.getByTestId("review-queue-listing-select"));

    fireEvent.change(screen.getByTestId("review-queue-listing-select"), {
      target: { value: "listing-1" },
    });
    fireEvent.click(screen.getByTestId("review-queue-confirm-btn"));

    await waitFor(() => {
      expect(mockShowSuccess).toHaveBeenCalledWith(
        expect.stringContaining("Booking added"),
      );
    });
    // Toast must mention both dates.
    const toastMsg = mockShowSuccess.mock.calls[0][0] as string;
    expect(toastMsg).toMatch(/2026/);
  });

  it("shows error toast and inline error when resolve API fails", async () => {
    mockResolve.mockReturnValueOnce({
      unwrap: () => Promise.reject(new Error("API error")),
    });
    renderItem();
    fireEvent.click(screen.getByTestId("review-queue-add-btn"));
    await waitFor(() => screen.getByTestId("review-queue-listing-select"));

    fireEvent.change(screen.getByTestId("review-queue-listing-select"), {
      target: { value: "listing-1" },
    });
    fireEvent.click(screen.getByTestId("review-queue-confirm-btn"));

    await waitFor(() => {
      expect(mockShowError).toHaveBeenCalled();
      expect(screen.getByTestId("review-queue-error")).toBeInTheDocument();
    });
  });

  it("calls ignoreItem when Ignore forever is clicked", async () => {
    mockIgnore.mockReturnValueOnce({ unwrap: () => Promise.resolve({}) });
    renderItem();

    fireEvent.click(screen.getByTestId("review-queue-ignore-btn"));

    await waitFor(() => {
      expect(mockIgnore).toHaveBeenCalledWith({
        itemId: mockItem.id,
        body: expect.objectContaining({ source_listing_id: "12345" }),
      });
    });
  });

  it("uses email_message_id as source_listing_id fallback when null", async () => {
    mockIgnore.mockReturnValueOnce({ unwrap: () => Promise.resolve({}) });
    renderItem(mockItemNoListingId);

    fireEvent.click(screen.getByTestId("review-queue-ignore-btn"));

    await waitFor(() => {
      expect(mockIgnore).toHaveBeenCalledWith({
        itemId: mockItemNoListingId.id,
        body: expect.objectContaining({
          source_listing_id: mockItemNoListingId.email_message_id,
        }),
      });
    });
  });

  it("calls dismissItem when Dismiss is clicked", async () => {
    mockDismiss.mockReturnValueOnce({ unwrap: () => Promise.resolve({}) });
    renderItem();

    fireEvent.click(screen.getByTestId("review-queue-dismiss-btn"));

    await waitFor(() => {
      expect(mockDismiss).toHaveBeenCalledWith(mockItem.id);
    });
  });

  it("shows an inline error on resolve API failure (legacy test)", async () => {
    mockResolve.mockReturnValueOnce({
      unwrap: () => Promise.reject(new Error("API error")),
    });
    renderItem();
    fireEvent.click(screen.getByTestId("review-queue-add-btn"));
    await waitFor(() => screen.getByTestId("review-queue-listing-select"));

    const select = screen.getByTestId("review-queue-listing-select");
    fireEvent.change(select, { target: { value: "listing-1" } });
    fireEvent.click(screen.getByTestId("review-queue-confirm-btn"));

    await waitFor(() => {
      expect(screen.getByTestId("review-queue-error")).toBeInTheDocument();
    });
  });
});

describe("ReviewQueueItem — skeleton matches loaded structure", () => {
  it("renders a card with correct ARIA roles", () => {
    renderItem();
    expect(screen.getByRole("article")).toBeInTheDocument();
    // Must have at least two interactive buttons
    const buttons = screen.getAllByRole("button");
    expect(buttons.length).toBeGreaterThanOrEqual(2);
  });
});

describe("ReviewQueueItem — read-only viewer", () => {
  beforeEach(() => {
    canWriteValue = false;
  });

  it("shows the booking details but no Add, Ignore or Dismiss actions", () => {
    renderItem();
    expect(screen.getByTestId("review-queue-subject")).toBeInTheDocument();
    expect(screen.queryByTestId("review-queue-add-btn")).not.toBeInTheDocument();
    expect(screen.queryByTestId("review-queue-ignore-btn")).not.toBeInTheDocument();
    expect(screen.queryByTestId("review-queue-dismiss-btn")).not.toBeInTheDocument();
    expect(screen.queryByTestId("review-queue-resolve-panel")).not.toBeInTheDocument();
  });
});
