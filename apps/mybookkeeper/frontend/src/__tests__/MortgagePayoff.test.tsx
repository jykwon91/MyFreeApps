/**
 * The payoff calculator page: which loan it opens on, what it shows as amounts
 * are typed, what it keeps in the URL, and what it says when it can't answer.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { MemoryRouter, useLocation } from "react-router-dom";
import { store } from "@/shared/store";
import MortgagePayoff from "@/app/pages/MortgagePayoff";
import type { Mortgage } from "@mybookkeeper/api-client/types/mortgage/mortgage";
import { queryStatus } from "@/test/rtk-query-status";
import { infiniteQueryData } from "@/test/rtk-infinite-query-data";

vi.mock("@/shared/hooks/useOrgRole", () => ({ useCanWrite: () => true }));

const mockRefetch = vi.fn();
let mockIsLoading = false;
let mockIsError = false;
let mockMortgages: Mortgage[] = [];

vi.mock("@mybookkeeper/api-client/store/mortgagesApi", () => ({
  useListMortgagePagesInfiniteQuery: vi.fn(() => ({
    ...infiniteQueryData(mockIsLoading || mockIsError ? undefined : { items: mockMortgages, total: mockMortgages.length, has_more: false }),
    isLoading: mockIsLoading,
    ...queryStatus({ failed: mockIsError, fetching: false }),
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
    refetch: mockRefetch,
  })),
  useCreateMortgageMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useExtractMortgageMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useExtractMortgageFromUploadMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
}));

const LOW: Mortgage = {
  id: "mtg-low",
  user_id: "user-1",
  organization_id: "org-1",
  property_id: "property-1",
  property_name: "6738 Peerless",
  source_document_id: null,
  lender: "Chase",
  account_number: null,
  current_balance_cents: 10_000_000,
  statement_date: "2026-08-01",
  original_principal_cents: null,
  interest_rate: "2.990",
  rate_type: "fixed",
  fixed_until: null,
  maturity_date: null,
  term_months: null,
  monthly_principal_cents: 17_000,
  monthly_interest_cents: 24_917,
  monthly_escrow_cents: 30_000,
  notes: null,
  created_at: "2026-08-01T00:00:00Z",
  updated_at: "2026-08-01T00:00:00Z",
};

const ARM: Mortgage = {
  ...LOW,
  id: "mtg-arm",
  property_name: "6732 Peerless",
  interest_rate: "8.250",
  rate_type: "arm",
  fixed_until: "2020-02-01",
  monthly_principal_cents: 6_377,
  monthly_interest_cents: 68_750,
};

const NO_RATE: Mortgage = { ...LOW, id: "mtg-none", property_name: "6734 Peerless", interest_rate: null };

function LocationProbe() {
  return <output data-testid="location-search">{useLocation().search}</output>;
}

function renderPage(url = "/mortgages/payoff") {
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[url]}>
        <MortgagePayoff />
        <LocationProbe />
      </MemoryRouter>
    </Provider>,
  );
}

const extraInput = () => screen.getByTestId("payoff-extra-input");

afterEach(() => vi.useRealTimers());

beforeEach(() => {
  // The loans' statement date: no payments have gone by since it.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-08-15T12:00:00"));
  mockIsLoading = false;
  mockIsError = false;
  mockMortgages = [LOW, NO_RATE, ARM];
  mockRefetch.mockReset();
});

describe("Mortgage payoff calculator", () => {
  it("opens on the highest rate, with the baseline and a prompt for an amount", () => {
    renderPage();
    expect(screen.getByTestId("payoff-loan-select")).toHaveValue("mtg-arm");
    expect(screen.getByTestId("payoff-enter-amount")).toBeInTheDocument();
    expect(screen.getByTestId("payoff-comparison")).not.toHaveTextContent("With extra");
    expect(screen.getByTestId("payoff-payment-input")).toHaveValue("751.27");
  });

  it("updates the result as an amount is typed and keeps it in the URL", async () => {
    renderPage();
    await userEvent.type(extraInput(), "200");
    expect(screen.getByTestId("payoff-interest-saved").textContent).toMatch(/^\$[\d,]+$/);
    expect(screen.getByTestId("payoff-headline")).toHaveTextContent("sooner");
    expect(screen.getByTestId("payoff-comparison")).toHaveTextContent("With extra");
    expect(screen.getByTestId("location-search")).toHaveTextContent("?extra=200");
    await userEvent.clear(extraInput());
    expect(screen.getByTestId("location-search")).toBeEmptyDOMElement();
  });

  it("restores the loan and amounts from the URL", () => {
    renderPage("/mortgages/payoff?loan=mtg-low&extra=150&lump=1000");
    expect(screen.getByTestId("payoff-loan-select")).toHaveValue("mtg-low");
    expect(extraInput()).toHaveValue("150");
    expect(screen.getByTestId("payoff-lump-input")).toHaveValue("1000");
  });

  it("falls back from a stale loan and unreadable amounts", () => {
    renderPage("/mortgages/payoff?loan=gone&extra=abc&lump=-4");
    expect(screen.getByTestId("payoff-loan-select")).toHaveValue("mtg-arm");
    expect(extraInput()).toHaveValue("");
    expect(screen.getByTestId("payoff-lump-input")).toHaveValue("");
  });

  it("says a lump sum at the balance pays the loan off", async () => {
    renderPage();
    await userEvent.type(screen.getByTestId("payoff-lump-input"), "100000");
    expect(screen.getByTestId("payoff-headline")).toHaveTextContent("Pays off the loan now");
  });

  it("ranks the loans by rate, keeps one with no rate, and selects on tap", async () => {
    renderPage("/mortgages/payoff?extra=100");
    const rows = within(screen.getByTestId("payoff-which-first")).getAllByRole("button");
    expect(rows.map((row) => row.getAttribute("data-testid"))).toEqual([
      "payoff-row-mtg-arm",
      "payoff-row-mtg-low",
      "payoff-row-mtg-none",
    ]);
    expect(rows[0]).toHaveTextContent("Best");
    expect(rows[0]).toHaveTextContent(/Saves \$[\d,]+Debt-free \w{3} \d{4}/);
    expect(rows[1]).not.toHaveTextContent("Best");
    expect(screen.getByTestId("payoff-baseline")).toHaveTextContent("Required payments only: debt-free");
    expect(screen.getByTestId("payoff-left-out")).toBeInTheDocument();
    expect(screen.getByTestId("payoff-own-note")).toBeInTheDocument();
    expect(rows[2]).toHaveTextContent("Needs a rate");

    await userEvent.click(rows[2]);
    expect(screen.getByTestId("payoff-loan-select")).toHaveValue("mtg-none");
    expect(screen.getByTestId("payoff-rate-input-error")).toHaveTextContent("Needs a rate");
    expect(screen.getByTestId("payoff-incomplete")).toBeInTheDocument();
    expect(screen.getByTestId("location-search")).toHaveTextContent("loan=mtg-none");

    await userEvent.type(screen.getByTestId("payoff-rate-input"), "3");
    expect(screen.getByTestId("payoff-interest-saved")).toBeInTheDocument();
  });

  it("puts the shorter, higher-rate loan first though the longer one saves more on its own", async () => {
    const loan = (id: string, interest_rate: string, current_balance_cents: number, payment: number) => ({
      ...LOW,
      id,
      interest_rate,
      current_balance_cents,
      monthly_principal_cents: payment,
      monthly_interest_cents: 0,
    });
    mockMortgages = [
      loan("middle", "7.125", 33_000_000, 222_327),
      loan("high", "8.250", 18_000_000, 174_625),
    ];
    renderPage("/mortgages/payoff?extra=300");
    const rows = within(screen.getByTestId("payoff-which-first")).getAllByRole("button");
    expect(rows.map((row) => row.getAttribute("data-testid"))).toEqual(["payoff-row-high", "payoff-row-middle"]);
    expect(rows[0]).toHaveTextContent("Best");

    const ownSaving = () => Number(screen.getByTestId("payoff-interest-saved").textContent?.replace(/\D/g, ""));
    const high = ownSaving();
    await userEvent.click(rows[1]);
    expect(ownSaving()).toBeGreaterThan(high);
  });

  it("shows the rate the comparison used when one is typed", async () => {
    renderPage("/mortgages/payoff?loan=mtg-low&extra=100");
    const rate = screen.getByTestId("payoff-rate-input");
    await userEvent.clear(rate);
    await userEvent.type(rate, "4");
    const row = screen.getByTestId("payoff-row-mtg-low");
    expect(row).toHaveTextContent("4%");
    expect(row).not.toHaveTextContent("2.990%");
  });

  it("marks nothing best until there is an amount", () => {
    renderPage();
    const list = screen.getByTestId("payoff-which-first");
    expect(list).not.toHaveTextContent("Best");
    expect(within(list).getAllByRole("button")[0]).toHaveTextContent("Enter an amount");
  });

  it("resets what was typed over a loan", async () => {
    renderPage();
    const balance = screen.getByTestId("payoff-balance-input");
    expect(screen.getByText(/^Statement date: Aug 1, 2026\./)).toBeInTheDocument();
    expect(screen.getByTestId("payoff-reset-button")).toBeDisabled();
    await userEvent.clear(balance);
    await userEvent.type(balance, "50000");
    expect(screen.getByText("Your figure, counted from today")).toBeInTheDocument();
    await userEvent.click(screen.getByTestId("payoff-reset-button"));
    expect(balance).toHaveValue("100000");
  });

  it("hides the result when the payment is below the interest", async () => {
    renderPage("/mortgages/payoff?extra=100");
    const payment = screen.getByTestId("payoff-payment-input");
    await userEvent.clear(payment);
    await userEvent.type(payment, "500");
    expect(screen.getByTestId("payoff-payment-too-low")).toHaveTextContent("$688");
    expect(screen.queryByTestId("payoff-interest-saved")).not.toBeInTheDocument();
  });

  it("warns when the payoff is far from the maturity date", () => {
    mockMortgages = [{ ...ARM, maturity_date: "2030-01-01" }];
    renderPage();
    expect(screen.getByTestId("payoff-maturity-warning")).toBeInTheDocument();
    expect(screen.queryByTestId("payoff-which-first")).not.toBeInTheDocument();
  });

  it("says an adjustable rate whose fixed period ended may have changed", async () => {
    renderPage();
    expect(screen.getByTestId("payoff-arm-note")).toHaveTextContent("may already have changed");
    await userEvent.selectOptions(screen.getByTestId("payoff-loan-select"), "mtg-low");
    expect(screen.queryByTestId("payoff-arm-note")).not.toBeInTheDocument();
  });

  it("shows a skeleton while loading", () => {
    mockIsLoading = true;
    renderPage();
    expect(screen.getByTestId("payoff-loading")).toBeInTheDocument();
  });

  it("offers a retry when the loans can't load", async () => {
    mockIsError = true;
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(mockRefetch).toHaveBeenCalled();
  });

  it("offers to add a loan when there are none", async () => {
    mockMortgages = [];
    renderPage();
    await userEvent.click(within(screen.getByTestId("payoff-empty")).getByRole("button", { name: "Add mortgage" }));
    expect(screen.getByTestId("add-mortgage-dialog")).toBeInTheDocument();
  });
});
