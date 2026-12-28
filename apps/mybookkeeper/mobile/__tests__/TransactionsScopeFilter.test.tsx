import type { TransactionListParams } from "@mybookkeeper/api-client/types/transaction/TransactionListParams";
import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { ToastProvider } from "@platform/mobile";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { useState } from "react";
import { Provider } from "react-redux";
import { NO_FILTERS } from "../src/constants/transactionFilters";
import TransactionsScreen from "../src/features/transactions/TransactionsScreen";
import { activeFilterCount, filtersFromParams, filtersToParams, reviewLink, toListParams } from "../src/features/transactions/transactionFilters";
import { workspaceChosen } from "../src/features/workspace/workspaceSlice";
import { session } from "../src/lib/session";
import { store } from "../src/lib/store";
import type { TransactionFilters } from "../src/types/TransactionFilters";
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

function threeScopes() {
  return startTransactionServer([
    aTransaction({ id: "r", vendor: "Rental one", transaction_scope: "rental" }),
    aTransaction({ id: "b", vendor: "Business one", transaction_scope: "business" }),
    aTransaction({ id: "p", vendor: "Personal one", transaction_scope: "personal" }),
  ]);
}

const listParams = (requests: { url?: string; params?: unknown }[]): TransactionListParams[] =>
  requests.filter((request) => request.url === "/transactions/page").map((request) => (request.params ?? {}) as TransactionListParams);

describe("the transaction list's scope filter", () => {
  it("offers every scope, then asks the server for the one picked and shows only its rows", async () => {
    const server = threeScopes();
    await renderScreen();
    await screen.findByText("Rental one");
    expect(listParams(server.requests)[0]).not.toHaveProperty("transaction_scope");

    await fireEvent.press(screen.getByRole("button", { name: /^Filters/ }));
    expect(screen.getByRole("radio", { name: "All scopes" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Rental" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Business" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("radio", { name: "Personal" }));
    await fireEvent.press(screen.getByRole("button", { name: "Show results" }));

    await waitFor(() => expect(shownVendors()).toEqual(["Personal one"]));
    expect(listParams(server.requests)).toContainEqual(expect.objectContaining({ transaction_scope: "personal" }));
    expect(screen.getByRole("button", { name: /^Filters, 1/ })).toBeTruthy();
  });

  it("opens already narrowed to a scope, and All scopes brings the rest back", async () => {
    const server = threeScopes();
    await renderScreen({ ...NO_FILTERS, scope: "business" });
    await waitFor(() => expect(shownVendors()).toEqual(["Business one"]));

    await fireEvent.press(screen.getByRole("button", { name: /^Filters/ }));
    await fireEvent.press(screen.getByRole("radio", { name: "All scopes" }));
    await fireEvent.press(screen.getByRole("button", { name: "Show results" }));
    await waitFor(() => expect(shownVendors()).toHaveLength(3));
    expect(listParams(server.requests).at(-1)).not.toHaveProperty("transaction_scope");
  });
});

describe("scope in the filters' address and params", () => {
  it("goes to the list as transaction_scope and counts as a filter", () => {
    const filters: TransactionFilters = { ...NO_FILTERS, scope: "personal" };
    expect(toListParams(filters, new Date())).toMatchObject({ transaction_scope: "personal" });
    expect(toListParams(NO_FILTERS, new Date())).not.toHaveProperty("transaction_scope");
    expect(activeFilterCount(filters)).toBe(1);
    expect(activeFilterCount(NO_FILTERS)).toBe(0);
  });

  it("survives a round trip through the Money tab's address, and ignores a scope that isn't one", () => {
    const filters: TransactionFilters = { ...NO_FILTERS, scope: "rental" };
    const params = filtersToParams(filters);
    expect(params.scope).toBe("rental");
    expect(filtersFromParams(params).scope).toBe("rental");
    expect(filtersToParams(NO_FILTERS).scope).toBe("");
    expect(filtersFromParams({ scope: "family" }).scope).toBeNull();
  });

  it("is carried to the review queue", () => {
    expect(reviewLink("t1", { ...NO_FILTERS, view: "review", scope: "personal" })).toContain("scope=personal");
    expect(reviewLink("t1", { ...NO_FILTERS, view: "review" })).not.toContain("scope");
  });
});
