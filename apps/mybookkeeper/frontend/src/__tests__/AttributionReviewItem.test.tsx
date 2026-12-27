import { infiniteQueryData } from "@/test/rtk-infinite-query-data";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { BrowserRouter } from "react-router-dom";
import { store } from "@/shared/store";
import AttributionReviewItem from "@/app/features/attribution/AttributionReviewItem";
import type { AttributionReviewItem as ReviewItemType } from "@mybookkeeper/api-client/types/attribution/attribution-review-item";

vi.mock("@mybookkeeper/api-client/store/attributionApi", () => ({
  useConfirmAttributionReviewMutation: vi.fn(),
  useRejectAttributionReviewMutation: vi.fn(),
  useAttributeTransactionManuallyMutation: vi.fn(),
}));
vi.mock("@mybookkeeper/api-client/store/applicantsApi", () => ({
  useListTenantPagesInfiniteQuery: vi.fn(),
  useGetApplicantByIdQuery: vi.fn(() => ({ currentData: undefined })),
}));
vi.mock("@mybookkeeper/api-client/store/propertiesApi", () => ({
  useGetPropertiesQuery: vi.fn(),
}));
vi.mock("@platform/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@platform/ui")>()),
  showError: vi.fn(),
  showSuccess: vi.fn(),
}));
vi.mock("@/app/features/personal-transfer/usePersonalTransferActions", () => ({
  usePersonalTransferActions: vi.fn(),
}));

import { showError } from "@platform/ui";
import { usePersonalTransferActions } from "@/app/features/personal-transfer/usePersonalTransferActions";
import {
  useAttributeTransactionManuallyMutation,
  useConfirmAttributionReviewMutation,
  useRejectAttributionReviewMutation,
} from "@mybookkeeper/api-client/store/attributionApi";
import { useListTenantPagesInfiniteQuery } from "@mybookkeeper/api-client/store/applicantsApi";
import { useGetPropertiesQuery } from "@mybookkeeper/api-client/store/propertiesApi";
import type { TenantListResponse } from "@mybookkeeper/api-client/types/applicant/tenant-list-response";

function tenantPages(items: unknown[]) {
  return {
    ...infiniteQueryData({ items, total: items.length, has_more: false } as TenantListResponse),
    isLoading: false,
    isFetching: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
    isError: false,
    refetch: vi.fn(),
  } as unknown as ReturnType<typeof useListTenantPagesInfiniteQuery>;
}

function makeItem(overrides: Partial<ReviewItemType> = {}): ReviewItemType {
  return {
    id: "rev-1",
    transaction_id: "txn-1",
    proposed_applicant_id: null,
    proposed_property_id: null,
    confidence: "fuzzy",
    status: "pending",
    created_at: "2026-05-01T10:00:00Z",
    resolved_at: null,
    transaction: {
      id: "txn-1",
      transaction_date: "2026-05-01",
      amount: "1500.00",
      vendor: null,
      payer_name: "Alice Johnsn",
      description: null,
      property_id: null,
      channel: null,
    },
    proposed_applicant: null,
    proposed_property: null,
    house_choices: [],
    ...overrides,
  };
}

const rentFuzzy = (): ReviewItemType =>
  makeItem({
    confidence: "fuzzy",
    proposed_applicant_id: "app-1",
    proposed_applicant: { id: "app-1", legal_name: "Alice Johnson" },
  });

const rentUnmatched = (): ReviewItemType =>
  makeItem({ confidence: "unmatched", proposed_applicant: null });

const airbnbFuzzy = (): ReviewItemType =>
  makeItem({
    confidence: "fuzzy",
    proposed_property_id: "p1",
    proposed_property: { id: "p1", name: "Beach House" },
    transaction: {
      id: "txn-1",
      transaction_date: "2026-05-01",
      amount: "920.00",
      vendor: null,
      payer_name: null,
      description: null,
      property_id: null,
      channel: "airbnb",
    },
  });

const airbnbUnmatched = (): ReviewItemType =>
  makeItem({
    confidence: "unmatched",
    transaction: {
      id: "txn-1",
      transaction_date: "2026-05-01",
      amount: "920.00",
      vendor: null,
      payer_name: null,
      description: null,
      property_id: null,
      channel: "airbnb",
    },
  });

let confirmTrigger: ReturnType<typeof vi.fn>;
let rejectTrigger: ReturnType<typeof vi.fn>;
let attributeTrigger: ReturnType<typeof vi.fn>;

function resolvedUnwrap() {
  return { unwrap: () => Promise.resolve({ ok: true, transaction_id: "t" }) };
}

function setConfirmLoading(isLoading: boolean) {
  vi.mocked(useConfirmAttributionReviewMutation).mockReturnValue([
    confirmTrigger,
    { isLoading },
  ] as unknown as ReturnType<typeof useConfirmAttributionReviewMutation>);
}
function setAttributeLoading(isLoading: boolean) {
  vi.mocked(useAttributeTransactionManuallyMutation).mockReturnValue([
    attributeTrigger,
    { isLoading },
  ] as unknown as ReturnType<typeof useAttributeTransactionManuallyMutation>);
}

const markTrigger = vi.fn(() => Promise.resolve(true));
function setMarking(isMarking: boolean) {
  vi.mocked(usePersonalTransferActions).mockReturnValue({
    mark: markTrigger,
    unmark: vi.fn(),
    isMarking,
    isUnmarking: false,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  confirmTrigger = vi.fn(resolvedUnwrap);
  rejectTrigger = vi.fn(() => ({ unwrap: () => Promise.resolve({ ok: true }) }));
  attributeTrigger = vi.fn(resolvedUnwrap);
  setConfirmLoading(false);
  vi.mocked(useRejectAttributionReviewMutation).mockReturnValue([
    rejectTrigger,
    { isLoading: false },
  ] as unknown as ReturnType<typeof useRejectAttributionReviewMutation>);
  setAttributeLoading(false);
  setMarking(false);
  vi.mocked(useListTenantPagesInfiniteQuery).mockReturnValue(tenantPages([{ id: "a1", legal_name: "Bob Tenant" }]));
  vi.mocked(useGetPropertiesQuery).mockReturnValue({
    data: [
      { id: "p1", name: "Beach House", is_active: true },
      { id: "p2", name: "Cabin", is_active: true },
    ],
    isLoading: false,
    isError: false,
  } as unknown as ReturnType<typeof useGetPropertiesQuery>);
});

function renderItem(item: ReviewItemType) {
  return render(
    <Provider store={store}>
      <BrowserRouter>
        <AttributionReviewItem item={item} />
      </BrowserRouter>
    </Provider>,
  );
}

describe("AttributionReviewItem", () => {
  it("rent rows offer 'Personal transfer'; payouts don't", () => {
    const { unmount } = renderItem(rentUnmatched());
    expect(
      within(screen.getByTestId("attribution-review-item-actions")).getByRole("button", { name: /Personal transfer/ }),
    ).toBeInTheDocument();
    unmount();
    renderItem(airbnbUnmatched());
    expect(screen.queryByRole("button", { name: /Personal transfer/ })).not.toBeInTheDocument();
  });

  it("marks the card's own payment as a personal transfer", () => {
    const item = rentUnmatched();
    renderItem(item);
    fireEvent.click(screen.getByRole("button", { name: /Personal transfer/ }));
    expect(markTrigger).toHaveBeenCalledWith(item.transaction?.id);
  });

  it("holds the card's other actions while a mark is in flight", () => {
    setMarking(true);
    renderItem(rentUnmatched());
    const actions = within(screen.getByTestId("attribution-review-item-actions"));
    expect(actions.getByRole("button", { name: /Marking/ })).toBeDisabled();
    for (const button of actions.getAllByRole("button")) expect(button).toBeDisabled();
  });

  it("renders a main column and an actions column inside the item row", () => {
    renderItem(rentFuzzy());
    const row = screen.getByTestId("attribution-review-item");
    expect(within(row).getByTestId("attribution-review-item-main")).toHaveTextContent("Alice Johnson");
    expect(
      within(within(row).getByTestId("attribution-review-item-actions")).getByRole("button", { name: /Yes, that's them/ }),
    ).toBeInTheDocument();
  });

  it("rent-fuzzy: shows 'Yes, that's them' + tenant name, no property/badge UI", () => {
    renderItem(rentFuzzy());
    expect(screen.getByRole("button", { name: /Yes, that's them/ })).toBeInTheDocument();
    expect(screen.getByText("Alice Johnson")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Not them" })).toBeInTheDocument();
    expect(screen.queryByText("Airbnb payout")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("combobox", { name: /pick a property/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("combobox", { name: /pick a tenant/i }),
    ).not.toBeInTheDocument();
  });

  it("rent-unmatched: shows tenant select + Link, reject label 'Not them'", () => {
    renderItem(rentUnmatched());
    expect(
      screen.getByRole("combobox", { name: /pick a tenant/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Bob Tenant" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Link$/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Not them" })).toBeInTheDocument();
    expect(
      screen.getByText("Couldn't match this to any of your tenants."),
    ).toBeInTheDocument();
  });

  it("airbnb-fuzzy: shows channel badge + 'Assign to <name>' + cue, no tenant picker", () => {
    renderItem(airbnbFuzzy());
    expect(screen.getByText("Airbnb payout")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Assign to Beach House/ }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Looks like a payout for/)).toBeInTheDocument();
    expect(screen.getByText("Beach House")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Not this property" })).toBeInTheDocument();
    expect(
      screen.queryByRole("combobox", { name: /pick a tenant/i }),
    ).not.toBeInTheDocument();
  });

  it("airbnb-unmatched: shows property select + Assign + badge, reject label 'Skip'", () => {
    renderItem(airbnbUnmatched());
    expect(screen.getByText("Airbnb payout")).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: /pick a property/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Beach House" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Assign$/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Skip" })).toBeInTheDocument();
    expect(
      screen.getByText("Couldn't figure out which property this payout belongs to."),
    ).toBeInTheDocument();
  });

  it("airbnb-fuzzy: confirm fires confirmReview({review_id, property_id}) — not applicant/attributeManually", async () => {
    renderItem(airbnbFuzzy());
    fireEvent.click(screen.getByRole("button", { name: /Assign to Beach House/ }));
    await waitFor(() =>
      expect(confirmTrigger).toHaveBeenCalledWith({
        review_id: "rev-1",
        property_id: "p1",
      }),
    );
    expect(attributeTrigger).not.toHaveBeenCalled();
  });

  it("airbnb-unmatched: Assign fires confirmReview({review_id, property_id}) — not attributeManually", async () => {
    renderItem(airbnbUnmatched());
    fireEvent.change(screen.getByRole("combobox", { name: /pick a property/i }), {
      target: { value: "p2" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Assign$/ }));
    await waitFor(() =>
      expect(confirmTrigger).toHaveBeenCalledWith({
        review_id: "rev-1",
        property_id: "p2",
      }),
    );
    expect(attributeTrigger).not.toHaveBeenCalled();
  });

  it("rent-unmatched: Link fires attributeManually({transaction_id, applicant_id}) — regression", async () => {
    renderItem(rentUnmatched());
    fireEvent.change(screen.getByRole("combobox", { name: /pick a tenant/i }), {
      target: { value: "a1" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Link$/ }));
    await waitFor(() =>
      expect(attributeTrigger).toHaveBeenCalledWith({
        transaction_id: "txn-1",
        applicant_id: "a1",
      }),
    );
    expect(confirmTrigger).not.toHaveBeenCalled();
  });

  it("rent-fuzzy: confirm fires confirmReview({review_id}) only — no property_id, no attributeManually (parity regression)", async () => {
    renderItem(rentFuzzy());
    fireEvent.click(screen.getByRole("button", { name: /Yes, that's them/ }));
    await waitFor(() =>
      expect(confirmTrigger).toHaveBeenCalledWith({ review_id: "rev-1" }),
    );
    expect(confirmTrigger).not.toHaveBeenCalledWith(
      expect.objectContaining({ property_id: expect.anything() }),
    );
    expect(attributeTrigger).not.toHaveBeenCalled();
  });

  it("all shapes: reject is disabled while the primary action is in flight", async () => {
    const pending = new Promise<{ ok: boolean }>(() => {});
    const pendingUnwrap = () => ({ unwrap: () => pending });

    // rent-fuzzy → confirm in flight
    confirmTrigger = vi.fn(pendingUnwrap);
    setConfirmLoading(true);
    let view = renderItem(rentFuzzy());
    fireEvent.click(screen.getByRole("button", { name: /Yes, that's them/ }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Not them" })).toBeDisabled(),
    );
    view.unmount();

    // airbnb-fuzzy → confirm in flight
    confirmTrigger = vi.fn(pendingUnwrap);
    setConfirmLoading(true);
    view = renderItem(airbnbFuzzy());
    fireEvent.click(screen.getByRole("button", { name: /Assign to Beach House/ }));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Not this property" }),
      ).toBeDisabled(),
    );
    view.unmount();

    // airbnb-unmatched → confirm (via picker) in flight
    confirmTrigger = vi.fn(pendingUnwrap);
    setConfirmLoading(true);
    view = renderItem(airbnbUnmatched());
    fireEvent.change(screen.getByRole("combobox", { name: /pick a property/i }), {
      target: { value: "p1" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Assign$/ }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Skip" })).toBeDisabled(),
    );
    view.unmount();

    // rent-unmatched → attributeManually in flight
    attributeTrigger = vi.fn(pendingUnwrap);
    setAttributeLoading(true);
    view = renderItem(rentUnmatched());
    fireEvent.change(screen.getByRole("combobox", { name: /pick a tenant/i }), {
      target: { value: "a1" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Link$/ }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Not them" })).toBeDisabled(),
    );
    view.unmount();
  });

  it("airbnb-fuzzy: while confirming, primary shows 'Assigning...' and reject is disabled", async () => {
    const pending = new Promise<{ ok: boolean }>(() => {});
    confirmTrigger = vi.fn(() => ({ unwrap: () => pending }));
    setConfirmLoading(true);
    renderItem(airbnbFuzzy());
    fireEvent.click(screen.getByRole("button", { name: /Assign to Beach House/ }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /Assigning/ })).toBeDisabled(),
    );
    expect(screen.getByRole("button", { name: "Not this property" })).toBeDisabled();
  });

  it("airbnb-unmatched: empty properties → message + disabled Assign + no picker", () => {
    vi.mocked(useGetPropertiesQuery).mockReturnValue({
      data: [],
      isLoading: false,
      isError: false,
    } as unknown as ReturnType<typeof useGetPropertiesQuery>);
    renderItem(airbnbUnmatched());
    expect(
      screen.getByText("No properties set up yet — add one in Settings."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Assign$/ })).toBeDisabled();
    expect(
      screen.queryByRole("combobox", { name: /pick a property/i }),
    ).not.toBeInTheDocument();
  });

  it("rent-unmatched: empty tenants → message + disabled Link + no picker", () => {
    vi.mocked(useListTenantPagesInfiniteQuery).mockReturnValue(tenantPages([]));
    renderItem(rentUnmatched());
    expect(
      screen.getByText(
        "No tenants with a signed lease yet — add one in Applicants.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Link$/ })).toBeDisabled();
    expect(
      screen.queryByRole("combobox", { name: /pick a tenant/i }),
    ).not.toBeInTheDocument();
  });

  it("shows the transaction's own day in a US timezone, not the day before", () => {
    const originalTz = process.env.TZ;
    process.env.TZ = "America/Los_Angeles";
    try {
      const item = rentFuzzy();
      renderItem({ ...item, transaction: { ...item.transaction!, transaction_date: "2026-11-05" } });
      expect(screen.getByText("11/5/2026")).toBeInTheDocument();
    } finally {
      process.env.TZ = originalTz;
    }
  });

  describe("tenant whose lease ran out and tenancy was never ended", () => {
    it("says why the payment asks instead of matching on its own", () => {
      renderItem({ ...rentFuzzy(), lapsed_tenancy_ended_on: "2025-06-30" });
      expect(screen.getByText(/Alice Johnson's lease ended .* and the tenancy is still open: confirm, or record a renewal or end the tenancy to stop these\./)).toBeInTheDocument();
    });

    it("says nothing when the lease has not lapsed", () => {
      renderItem({ ...rentFuzzy(), lapsed_tenancy_ended_on: null });
      expect(screen.queryByText(/tenancy is still open/)).not.toBeInTheDocument();
    });
  });

  describe("tenant with leases at two houses", () => {
    const twoHouses = (): ReviewItemType => ({
      ...rentFuzzy(),
      house_choices: [
        { id: "h-early", name: "Maple House" },
        { id: "h-late", name: "Oak House" },
      ],
    });

    it("names the conflict and offers each house, none preselected", () => {
      renderItem(twoHouses());
      expect(screen.getByText(/has leases at 2 houses on this date/)).toBeInTheDocument();
      expect(screen.queryByText(/Looks like/)).not.toBeInTheDocument();
      const group = screen.getByRole("group", { name: /which house/i });
      const radios = within(group).getAllByRole("radio");
      expect(radios.map((r) => (r as HTMLInputElement).checked)).toEqual([false, false]);
      expect(within(group).getByLabelText("Maple House")).toBeInTheDocument();
      expect(within(group).getByLabelText("Oak House")).toBeInTheDocument();
    });

    it("keeps confirm disabled until a house is picked", () => {
      renderItem(twoHouses());
      const confirm = screen.getByRole("button", { name: /Confirm house/ });
      expect(confirm).toBeDisabled();
      fireEvent.click(screen.getByLabelText("Maple House"));
      expect(confirm).toBeEnabled();
    });

    it("sends the tenant and the picked house together", async () => {
      renderItem(twoHouses());
      fireEvent.click(screen.getByLabelText("Maple House"));
      fireEvent.click(screen.getByRole("button", { name: /Confirm house/ }));
      await waitFor(() =>
        expect(confirmTrigger).toHaveBeenCalledWith({
          review_id: "rev-1",
          applicant_id: "app-1",
          property_id: "h-early",
        }),
      );
    });

    it("shows the server's reason when it answers 422", async () => {
      confirmTrigger.mockReturnValue({
        unwrap: () =>
          Promise.reject({ status: 422, data: { detail: "That house does not hold a lease on the payment date" } }),
      });
      renderItem(twoHouses());
      fireEvent.click(screen.getByLabelText("Oak House"));
      fireEvent.click(screen.getByRole("button", { name: /Confirm house/ }));
      await waitFor(() =>
        expect(showError).toHaveBeenCalledWith("That house does not hold a lease on the payment date"),
      );
    });

    it("falls back to the generic message for other failures", async () => {
      confirmTrigger.mockReturnValue({ unwrap: () => Promise.reject({ status: 500, data: { detail: "boom" } }) });
      renderItem(twoHouses());
      fireEvent.click(screen.getByLabelText("Oak House"));
      fireEvent.click(screen.getByRole("button", { name: /Confirm house/ }));
      await waitFor(() => expect(showError).toHaveBeenCalledWith("Couldn't confirm that. Try again?"));
    });

    it("counts the houses when there are three", () => {
      renderItem({ ...twoHouses(), house_choices: [...twoHouses().house_choices, { id: "h-third", name: "Pine House" }] });
      expect(screen.getByText(/has leases at 3 houses on this date/)).toBeInTheDocument();
    });

    it("disables confirm when a refetch drops the picked house", () => {
      const { rerender } = renderItem(twoHouses());
      fireEvent.click(screen.getByLabelText("Maple House"));
      expect(screen.getByRole("button", { name: /Confirm house/ })).toBeEnabled();
      const refetched: ReviewItemType = {
        ...twoHouses(),
        house_choices: [{ id: "h-late", name: "Oak House" }, { id: "h-third", name: "Pine House" }],
      };
      rerender(
        <Provider store={store}>
          <BrowserRouter>
            <AttributionReviewItem item={refetched} />
          </BrowserRouter>
        </Provider>,
      );
      expect(screen.getByRole("button", { name: /Confirm house/ })).toBeDisabled();
    });

    it("disables the picker while another action is in flight", () => {
      setMarking(true);
      renderItem(twoHouses());
      expect(screen.getByRole("group", { name: /which house/i })).toBeDisabled();
    });

    it("a normal fuzzy card has no picker and confirms with only the review id", async () => {
      renderItem(rentFuzzy());
      expect(screen.queryByRole("radio")).not.toBeInTheDocument();
      expect(screen.getByText(/Looks like/)).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: /Yes, that's them/ }));
      await waitFor(() => expect(confirmTrigger).toHaveBeenCalledWith({ review_id: "rev-1" }));
    });
  });
});
