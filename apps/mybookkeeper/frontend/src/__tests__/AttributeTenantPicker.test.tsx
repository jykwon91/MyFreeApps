import { infiniteQueryData } from "@/test/rtk-infinite-query-data";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { store } from "@/shared/store";
import AttributeTenantPicker from "@/app/features/transactions/AttributeTenantPicker";

vi.mock("@mybookkeeper/api-client/store/applicantsApi", () => ({
  useListTenantPagesInfiniteQuery: vi.fn(),
  useGetApplicantByIdQuery: vi.fn(() => ({ currentData: undefined })),
}));
vi.mock("@mybookkeeper/api-client/store/attributionApi", () => ({
  useAttributeTransactionManuallyMutation: vi.fn(),
}));
vi.mock("@platform/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@platform/ui")>()),
  showError: vi.fn(),
  showSuccess: vi.fn(),
}));

import { useListTenantPagesInfiniteQuery } from "@mybookkeeper/api-client/store/applicantsApi";
import type { TenantListResponse } from "@mybookkeeper/api-client/types/applicant/tenant-list-response";
import { localToday } from "@platform/core/utils/localToday";
import { useAttributeTransactionManuallyMutation } from "@mybookkeeper/api-client/store/attributionApi";
import { showSuccess } from "@platform/ui";

const resolvedUnwrap = () => ({ unwrap: () => Promise.resolve({ ok: true }) });
let attributeTrigger: ReturnType<typeof vi.fn>;

function mockTenants({ data, isLoading = false }: { data?: unknown; isLoading?: boolean }): void {
  vi.mocked(useListTenantPagesInfiniteQuery).mockReturnValue({
    ...infiniteQueryData(data as TenantListResponse | undefined),
    isLoading,
    isFetching: isLoading,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
    isError: false,
    refetch: vi.fn(),
  } as unknown as ReturnType<typeof useListTenantPagesInfiniteQuery>);
}

beforeEach(() => {
  vi.clearAllMocks();
  attributeTrigger = vi.fn(resolvedUnwrap);
  vi.mocked(useAttributeTransactionManuallyMutation).mockReturnValue([
    attributeTrigger,
    { isLoading: false },
  ] as unknown as ReturnType<typeof useAttributeTransactionManuallyMutation>);
});

function renderPicker(currentApplicantId: string | null = null) {
  return render(
    <Provider store={store}>
      <AttributeTenantPicker
        transactionId="txn-1"
        currentApplicantId={currentApplicantId}
        currentAttributionSource={null}
      />
    </Provider>,
  );
}

describe("AttributeTenantPicker", () => {
  it("pages through the dedicated tenants endpoint, including ended tenants", () => {
    // Regression guard: the generic /applicants endpoint hides lease_signed
    // applicants, and a fixed limit (the server caps it at 100) left later
    // tenants out. The picker pages the tenants endpoint instead.
    mockTenants({ data: { items: [], total: 0, has_more: false } });
    renderPicker();
    expect(vi.mocked(useListTenantPagesInfiniteQuery)).toHaveBeenCalledWith({ include_ended: true, today: localToday() });
  });

  it("shows a loading skeleton while fetching (no empty message, no select)", () => {
    mockTenants({ isLoading: true });
    renderPicker();
    expect(document.querySelector('[aria-busy="true"]')).toBeInTheDocument();
    expect(
      screen.queryByText("No lease-signed tenants to link to."),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("shows the empty message when there are no lease-signed tenants", () => {
    mockTenants({ data: { items: [], total: 0, has_more: false } });
    renderPicker();
    expect(
      screen.getByText("No lease-signed tenants to link to."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("renders a tenant option for each lease-signed tenant returned", () => {
    mockTenants({
      data: {
        items: [
          { id: "a1", legal_name: "Parker Example" },
          { id: "a2", legal_name: "Dana Wells" },
        ],
        total: 2,
        has_more: false,
      },
    });
    renderPicker();
    expect(
      screen.queryByText("No lease-signed tenants to link to."),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Parker Example" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Dana Wells" }),
    ).toBeInTheDocument();
  });

  it("keeps a payment linked to an ended tenant selected, labelled and sorted last", () => {
    // Regression: ending a tenancy made its payments look unattributed —
    // the picker only listed active tenants, so the linked applicant_id had
    // no <option> and the select fell back to "— select tenant —".
    mockTenants({
      data: {
        items: [
          { id: "ended-1", legal_name: "Blake Demo", tenant_ended_at: "2026-09-01T00:00:00Z", contract_end: null },
          { id: "a2", legal_name: "Dana Wells", tenant_ended_at: null, contract_end: null },
        ],
        total: 2,
        has_more: false,
      },
    });
    renderPicker("ended-1");
    const select = screen.getByRole("combobox", { name: /select tenant/i }) as HTMLSelectElement;
    expect(select.value).toBe("ended-1");
    const labels = Array.from(select.options).map((o) => o.textContent);
    expect(labels).toEqual(["— select tenant —", "Dana Wells", "Blake Demo (ended)"]);
  });

  it("links the payment to the selected tenant", async () => {
    mockTenants({
      data: {
        items: [{ id: "a1", legal_name: "Parker Example" }],
        total: 1,
        has_more: false,
      },
    });
    renderPicker();

    fireEvent.change(screen.getByRole("combobox", { name: /select tenant/i }), {
      target: { value: "a1" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Link$/ }));

    await waitFor(() => {
      expect(attributeTrigger).toHaveBeenCalledWith({
        transaction_id: "txn-1",
        applicant_id: "a1",
      });
    });
    expect(vi.mocked(showSuccess)).toHaveBeenCalledWith(
      "Payment linked to tenant.",
    );
  });
});
