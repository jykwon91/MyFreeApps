import type { TransactionListParams } from "@mybookkeeper/api-client/types/transaction/TransactionListParams";
import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { ToastProvider } from "@platform/mobile";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { useState } from "react";
import { Provider } from "react-redux";
import { NO_FILTERS } from "../src/constants/transactionFilters";
import TransactionsScreen from "../src/features/transactions/TransactionsScreen";
import { activeFilterCount, filtersFromParams, filtersToParams, reviewLink, toListParams, transactionsLink } from "../src/features/transactions/transactionFilters";
import { workspaceChosen } from "../src/features/workspace/workspaceSlice";
import { session } from "../src/lib/session";
import { store } from "../src/lib/store";
import type { TransactionFilters } from "../src/types/TransactionFilters";
import { anAccount } from "../test-support/financialAccountsServer";
import { aTransaction, startTransactionServer } from "../test-support/transactionsServer";

jest.mock("expo-router", () => ({
  router: { push: jest.fn() },
  useIsFocused: () => true,
  useFocusEffect: (callback: () => void) => {
    const { useEffect } = jest.requireActual("react");
    useEffect(callback, [callback]);
  },
}));

const originalAdapter = api.defaults.adapter;
const CHECKING = "11111111-1111-4111-8111-111111111111";
const CARD = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  session.tokenStore.set("token");
  store.dispatch(baseApi.util.resetApiState());
  store.dispatch(workspaceChosen("w1"));
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
});

function Harness({ initial }: { initial: TransactionFilters }) {
  const [filters, setFilters] = useState(initial);
  return (
    <TransactionsScreen
      filters={filters}
      onFiltersChange={setFilters}
      onVendorChange={(vendor) => setFilters((current) => ({ ...current, vendor }))}
    />
  );
}

async function renderScreen(initial: TransactionFilters = NO_FILTERS) {
  await render(
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>
        <Harness initial={initial} />
      </ToastProvider>
    </Provider>,
  );
}

const shownVendors = (): string[] => (screen.getByTestId("transactions-list").props.data as { vendor: string }[]).map((row) => row.vendor);

function twoAccounts() {
  const server = startTransactionServer([
    aTransaction({ id: "c", vendor: "Paid by checking", account_id: CHECKING }),
    aTransaction({ id: "k", vendor: "Paid by card", account_id: CARD }),
    aTransaction({ id: "x", vendor: "Card payoff", transaction_type: "transfer", category: "transfer", account_id: CHECKING, transfer_to_account_id: CARD }),
    aTransaction({ id: "n", vendor: "No account" }),
  ]);
  server.accounts = [anAccount({ id: CHECKING, name: "Test Checking", mask: "1111" }), anAccount({ id: CARD, name: "Test Card", mask: null })];
  return server;
}

const listParams = (requests: { url?: string; params?: unknown }[]): TransactionListParams[] =>
  requests.filter((request) => request.url === "/transactions/page").map((request) => (request.params ?? {}) as TransactionListParams);

describe("the account on each transaction row", () => {
  it("names the account a row moved money in, both sides of a transfer, and nothing for a row with none", async () => {
    twoAccounts();
    await renderScreen();
    expect(await screen.findByLabelText(/Paid by checking.*Test Checking ··1111/)).toBeTruthy();
    expect(screen.getByLabelText(/Paid by card.*Test Card/)).toBeTruthy();
    expect(screen.getByLabelText(/Card payoff.*Test Checking ··1111 → Test Card/)).toBeTruthy();
    expect(screen.getByLabelText(/No account/).props.accessibilityLabel).not.toMatch(/Deleted account/);
  });

  it("reads a deleted account as deleted rather than leaving the row blank", async () => {
    const server = twoAccounts();
    server.accounts = [anAccount({ id: CARD, name: "Test Card", mask: null })];
    await renderScreen();
    expect(await screen.findByLabelText(/Paid by checking.*Deleted account/)).toBeTruthy();
  });

  it("names no account until the accounts have loaded, so a slow list doesn't read every row as deleted", async () => {
    const server = twoAccounts();
    server.failAccountsWith = 500;
    await renderScreen();
    expect(await screen.findByLabelText(/Paid by checking/)).toBeTruthy();
    expect(screen.getByLabelText(/Paid by checking/).props.accessibilityLabel).not.toMatch(/Deleted account|Test Checking/);
  });
});

describe("the transaction list's account filter", () => {
  it("offers every account, then asks the server for the one picked and shows its rows, a transfer on either side included", async () => {
    const server = twoAccounts();
    await renderScreen();
    await screen.findByText("Paid by card");
    expect(listParams(server.requests)[0]).not.toHaveProperty("account_id");

    await fireEvent.press(screen.getByRole("button", { name: /^Filters/ }));
    expect(screen.getByRole("radio", { name: "All Accounts" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("radio", { name: "Test Card" }));
    await fireEvent.press(screen.getByRole("button", { name: "Show results" }));

    await waitFor(() => expect(shownVendors()).toEqual(["Paid by card", "Card payoff"]));
    expect(listParams(server.requests)).toContainEqual(expect.objectContaining({ account_id: CARD }));
    expect(screen.getByRole("button", { name: /^Filters, 1/ })).toBeTruthy();
    expect(screen.getByText(/^2 transactions · Test Card$/)).toBeTruthy();
  });

  it("opens already narrowed to an account, and All Accounts brings the rest back", async () => {
    twoAccounts();
    await renderScreen({ ...NO_FILTERS, accountId: CHECKING });
    await waitFor(() => expect(shownVendors()).toEqual(["Paid by checking", "Card payoff"]));

    await fireEvent.press(screen.getByRole("button", { name: /^Filters/ }));
    await fireEvent.press(screen.getByRole("radio", { name: "All Accounts" }));
    await fireEvent.press(screen.getByRole("button", { name: "Show results" }));
    await waitFor(() => expect(shownVendors()).toHaveLength(4));
  });

  it("Clear all in the filter sheet removes the account filter too", async () => {
    twoAccounts();
    await renderScreen({ ...NO_FILTERS, accountId: CHECKING });
    await waitFor(() => expect(shownVendors()).toEqual(["Paid by checking", "Card payoff"]));
    await fireEvent.press(screen.getByRole("button", { name: /^Filters/ }));
    await fireEvent.press(screen.getByRole("button", { name: "Clear all" }));
    await fireEvent.press(screen.getByRole("button", { name: "Show results" }));
    await waitFor(() => expect(shownVendors()).toHaveLength(4));
    expect(screen.getByRole("button", { name: "Filters" })).toBeTruthy();
  });

  it("doesn't call the filtered account deleted while the accounts are missing", async () => {
    const server = twoAccounts();
    server.failAccountsWith = 500;
    await renderScreen({ ...NO_FILTERS, accountId: CHECKING });
    await waitFor(() => expect(shownVendors()).toEqual(["Paid by checking", "Card payoff"]));
    expect(screen.queryByText(/Deleted account/)).toBeNull();
  });

  it("still shows the account section when an account filter is on but no account is known, so it can be cleared", async () => {
    const server = twoAccounts();
    server.accounts = [];
    await renderScreen({ ...NO_FILTERS, accountId: CHECKING });
    await fireEvent.press(await screen.findByRole("button", { name: /^Filters/ }));
    expect(screen.getByRole("radio", { name: "All Accounts" })).toBeTruthy();
  });

  it("has no account section for someone with no accounts", async () => {
    startTransactionServer([aTransaction({ id: "a", vendor: "Only one" })]);
    await renderScreen();
    await screen.findByText("Only one");
    await fireEvent.press(screen.getByRole("button", { name: /^Filters/ }));
    expect(screen.queryByRole("radio", { name: "All Accounts" })).toBeNull();
  });

  it("says when the accounts didn't load and retries them, instead of hiding the section", async () => {
    const server = twoAccounts();
    server.failAccountsWith = 500;
    await renderScreen();
    await screen.findByText("Paid by card");
    await fireEvent.press(screen.getByRole("button", { name: /^Filters/ }));
    expect(await screen.findByText("I couldn't load your accounts.")).toBeTruthy();

    server.failAccountsWith = null;
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("radio", { name: "Test Card" })).toBeTruthy();
  });
});

describe("the account filter in a link", () => {
  it("round-trips through the address and counts as one filter", () => {
    const filters = { ...NO_FILTERS, accountId: CARD };
    expect(filtersFromParams({ ...filtersToParams(filters) })).toMatchObject({ accountId: CARD });
    expect(toListParams(filters, new Date(2026, 2, 1))).toMatchObject({ account_id: CARD });
    expect(activeFilterCount(filters)).toBe(1);
    expect(transactionsLink(filters)).toContain(`account=${CARD}`);
    expect(reviewLink("t1", filters)).toContain(`account=${CARD}`);
  });

  it("ignores an account that isn't an id, so a mangled link shows everything instead of nothing", () => {
    expect(filtersFromParams({ account: "not-an-id" }).accountId).toBeNull();
    expect(filtersFromParams({}).accountId).toBeNull();
  });
});
