import { LOAN_PAYEE_LABELS as L } from "@mybookkeeper/api-client/constants/loanPayeeLabels";
import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { ToastProvider } from "@platform/mobile";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { AxiosAdapter, AxiosRequestConfig } from "axios";
import { Provider } from "react-redux";
import TransactionDetailScreen from "../src/features/transactions/TransactionDetailScreen";
import { workspaceChosen } from "../src/features/workspace/workspaceSlice";
import { session } from "../src/lib/session";
import { store } from "../src/lib/store";
import { LOAN_PAYEE_MESSAGES } from "../src/constants/loanPayee";
import { aTransaction, startTransactionServer, type FakeTransactionServer } from "../test-support/transactionsServer";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true, setParams: jest.fn() } }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const originalAdapter = api.defaults.adapter;

beforeEach(() => {
  session.tokenStore.set("token");
  store.dispatch(baseApi.util.resetApiState());
  store.dispatch(workspaceChosen("w1"));
  jest.clearAllMocks();
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
});

function screenFor(id: string) {
  return (
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>
        <TransactionDetailScreen id={id} reviewQueue={null} />
      </ToastProvider>
    </Provider>
  );
}

async function renderScreen() {
  return render(screenFor("t1"));
}

/** Holds every loan-payee request that matches `matches` until the returned release is called. */
function holdLoanPayee(matches: (config: AxiosRequestConfig) => boolean): () => void {
  const answer = api.defaults.adapter as AxiosAdapter;
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  api.defaults.adapter = async (config) => {
    if (config.url?.endsWith("/loan-payee") && matches(config)) await held;
    return answer(config);
  };
  return release;
}

/** Answers every loan-payee write with `fail`, and everything else as the fake server does. */
function failWritesWith(fail: (config: AxiosRequestConfig) => Promise<never>): void {
  const answer = api.defaults.adapter as AxiosAdapter;
  api.defaults.adapter = async (config) => (config.url?.endsWith("/loan-payee") && config.method !== "get" ? fail(config) : answer(config));
}

function serve(overrides: Partial<FakeTransactionServer> = {}, transaction = aTransaction()): FakeTransactionServer {
  const server = startTransactionServer([transaction]);
  server.loanPayee = { payee: "Home Depot", kind: null, can_tag: true };
  Object.assign(server, overrides);
  return server;
}

const loanPayeeCalls = (server: FakeTransactionServer) => server.requests.filter((request) => request.url?.endsWith("/loan-payee"));

describe("the mortgage or loan section on a transaction", () => {
  it("offers to count the payee as a mortgage or a loan", async () => {
    serve();
    await renderScreen();
    expect(await screen.findByText(L.help("Home Depot"))).toBeTruthy();
    expect(screen.getByRole("button", { name: L.tagMortgage })).toBeTruthy();
    expect(screen.getByRole("button", { name: L.tagLoan })).toBeTruthy();
  });

  it("shows a skeleton that mirrors the section while it checks the payee", async () => {
    serve();
    const release = holdLoanPayee(() => true);
    await renderScreen();
    expect(await screen.findByTestId("loan-payee-skeleton")).toBeTruthy();
    expect(screen.getByLabelText(LOAN_PAYEE_MESSAGES.checking)).toBeTruthy();
    release();
    expect(await screen.findByText(L.help("Home Depot"))).toBeTruthy();
    expect(screen.queryByTestId("loan-payee-skeleton")).toBeNull();
  });

  it("shows only the tapped button as saving and disables the other", async () => {
    serve();
    await renderScreen();
    await screen.findByText(L.help("Home Depot"));
    const release = holdLoanPayee((config) => config.method === "put");
    await fireEvent.press(screen.getByRole("button", { name: L.tagLoan }));
    expect(await screen.findByText(L.tagPending)).toBeTruthy();
    expect(screen.getAllByText(L.tagPending)).toHaveLength(1);
    expect(screen.getByText(L.tagMortgage)).toBeTruthy();
    expect(screen.getByRole("button", { name: L.tagMortgage }).props.accessibilityState.disabled).toBe(true);
    release();
    expect(await screen.findByText(L.tagged("Home Depot", "loan"))).toBeTruthy();
  });

  it("shows nothing of the last transaction's payee while the next one loads", async () => {
    const server = startTransactionServer([aTransaction({ id: "t1" }), aTransaction({ id: "t2", vendor: "Shell" })]);
    server.loanPayee = { payee: "Home Depot", kind: null, can_tag: true };
    const view = await renderScreen();
    expect(await screen.findByText(L.help("Home Depot"))).toBeTruthy();
    server.loanPayee = { payee: "Shell", kind: null, can_tag: true };
    const release = holdLoanPayee(() => true);
    await view.rerender(screenFor("t2"));
    expect(await screen.findByTestId("loan-payee-skeleton")).toBeTruthy();
    expect(screen.queryByText(L.help("Home Depot"))).toBeNull();
    release();
    expect(await screen.findByText(L.help("Shell"))).toBeTruthy();
  });

  it.each([
    ["a 5xx with no detail", () => Promise.reject(Object.assign(new Error("502"), { isAxiosError: true, response: { status: 502, data: "<html>", headers: {} } }))],
    ["no answer at all", () => Promise.reject(Object.assign(new Error("Network Error"), { isAxiosError: true }))],
  ])("says trying again is safe after %s", async (_name, fail) => {
    serve();
    await renderScreen();
    await screen.findByText(L.help("Home Depot"));
    failWritesWith(fail);
    await fireEvent.press(screen.getByRole("button", { name: L.tagMortgage }));
    expect(await screen.findByText(/Trying again is safe\./)).toBeTruthy();
    expect(screen.queryByText(L.tagFailed)).toBeNull();
  });

  it("tags the payee, says so, and then offers to take it back", async () => {
    const server = serve();
    await renderScreen();
    await fireEvent.press(await screen.findByRole("button", { name: L.tagMortgage }));
    expect(await screen.findByText(L.taggedToast("Home Depot"))).toBeTruthy();
    expect(loanPayeeCalls(server).find((request) => request.method === "put")?.data).toBe(JSON.stringify({ kind: "mortgage" }));
    expect(await screen.findByText(L.tagged("Home Depot", "mortgage"))).toBeTruthy();
    expect(screen.getByRole("button", { name: L.untag })).toBeTruthy();
  });

  it("tags a loan the same way", async () => {
    const server = serve();
    await renderScreen();
    await fireEvent.press(await screen.findByRole("button", { name: L.tagLoan }));
    expect(await screen.findByText(L.tagged("Home Depot", "loan"))).toBeTruthy();
    expect(server.loanPayee.kind).toBe("loan");
  });

  it("untags a tagged payee and says so", async () => {
    const server = serve();
    server.loanPayee = { payee: "Home Depot", kind: "loan", can_tag: true };
    await renderScreen();
    await fireEvent.press(await screen.findByRole("button", { name: L.untag }));
    expect(await screen.findByText(L.untaggedToast("Home Depot"))).toBeTruthy();
    expect(server.loanPayee.kind).toBeNull();
    expect(await screen.findByRole("button", { name: L.tagMortgage })).toBeTruthy();
  });

  it("tells a failed tag in fixed words and leaves the payee untagged", async () => {
    const server = serve();
    await renderScreen();
    await screen.findByText(L.help("Home Depot"));
    server.failLoanPayeeWith = 500;
    await fireEvent.press(screen.getByRole("button", { name: L.tagMortgage }));
    expect(await screen.findByText(L.tagFailed)).toBeTruthy();
    expect(server.loanPayee.kind).toBeNull();
    await waitFor(() => expect(screen.getByRole("button", { name: L.tagMortgage })).toBeTruthy());
  });

  it("tells a failed untag in fixed words and keeps it tagged", async () => {
    const server = serve();
    server.loanPayee = { payee: "Home Depot", kind: "mortgage", can_tag: true };
    await renderScreen();
    await screen.findByRole("button", { name: L.untag });
    server.failLoanPayeeWith = 400;
    await fireEvent.press(screen.getByRole("button", { name: L.untag }));
    expect(await screen.findByText(L.untagFailed)).toBeTruthy();
    expect(screen.getByText(L.tagged("Home Depot", "mortgage"))).toBeTruthy();
  });

  it("says it couldn't check when the read fails", async () => {
    serve({ failLoanPayeeWith: 500 });
    await renderScreen();
    expect(await screen.findByText(L.loadFailed)).toBeTruthy();
    expect(screen.queryByRole("button", { name: L.tagMortgage })).toBeNull();
  });

  it("shows nothing for a payee that can't be tagged", async () => {
    const server = serve();
    server.loanPayee = { payee: "", kind: null, can_tag: false };
    await renderScreen();
    await screen.findByText("Home Depot");
    await waitFor(() => expect(screen.queryByTestId("loan-payee-skeleton")).toBeNull());
    expect(screen.queryByText(L.heading)).toBeNull();
  });

  it("is hidden from someone with read-only access, and asks nothing", async () => {
    const server = serve({ role: "viewer" });
    await renderScreen();
    await screen.findByText("Home Depot");
    await waitFor(() => expect(screen.queryByTestId("loan-payee-skeleton")).toBeNull());
    expect(screen.queryByText(L.heading)).toBeNull();
    expect(screen.queryByRole("button", { name: L.tagMortgage })).toBeNull();
    expect(loanPayeeCalls(server)).toEqual([]);
  });

  it.each([
    ["income", aTransaction({ transaction_type: "income", category: "rental_revenue" })],
    ["a duplicate", aTransaction({ status: "duplicate" })],
    ["a personal transfer", aTransaction({ status: "personal_transfer" })],
  ])("is hidden on %s, and asks nothing", async (_name, transaction) => {
    const server = serve({}, transaction);
    await renderScreen();
    await screen.findByText("Home Depot");
    expect(screen.queryByText(L.heading)).toBeNull();
    expect(loanPayeeCalls(server)).toEqual([]);
  });
});
