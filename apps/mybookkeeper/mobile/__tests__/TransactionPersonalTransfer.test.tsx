import { PERSONAL_TRANSFER_LABELS as L } from "@mybookkeeper/api-client/constants/personalTransferLabels";
import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { ToastProvider } from "@platform/mobile";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Provider } from "react-redux";
import TransactionDetailScreen from "../src/features/transactions/TransactionDetailScreen";
import { workspaceChosen } from "../src/features/workspace/workspaceSlice";
import { session } from "../src/lib/session";
import { store } from "../src/lib/store";
import { holdAndCountWrites } from "../test-support/holdAndCountWrites";
import { anAccount } from "../test-support/financialAccountsServer";
import { aTransaction, startTransactionServer, type FakeTransactionServer } from "../test-support/transactionsServer";

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true, setParams: jest.fn() },
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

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

async function renderScreen() {
  await render(
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>
        <TransactionDetailScreen id="t1" reviewQueue={null} />
      </ToastProvider>
    </Provider>,
  );
}

const writesTo = (server: FakeTransactionServer, suffix: string) =>
  server.requests.filter((request) => request.method !== "get" && request.url?.endsWith(suffix));

describe("a transaction's account on its detail screen", () => {
  it("names the account", async () => {
    const server = startTransactionServer([aTransaction({ account_id: CHECKING })]);
    server.accounts = [anAccount({ id: CHECKING, name: "Test Checking", mask: "1111" })];
    await renderScreen();
    expect(await screen.findByText("Test Checking ··1111")).toBeTruthy();
    expect(screen.getByText("Account")).toBeTruthy();
  });

  it("names both sides of a transfer", async () => {
    const server = startTransactionServer([aTransaction({ transaction_type: "transfer", category: "transfer", account_id: CHECKING, transfer_to_account_id: CARD })]);
    server.accounts = [anAccount({ id: CHECKING, name: "Test Checking", mask: "1111" }), anAccount({ id: CARD, name: "Test Card", mask: null })];
    await renderScreen();
    expect(await screen.findByText("Test Checking ··1111 → Test Card")).toBeTruthy();
  });

  it("has no account line for a row with none", async () => {
    startTransactionServer([aTransaction()]);
    await renderScreen();
    await screen.findByText("Home Depot");
    expect(screen.queryByText("Account")).toBeNull();
  });
});

describe("marking a transaction a personal transfer", () => {
  it("marks it, says so with an Undo, and Undo puts it back and also stops skipping the sender", async () => {
    const server = startTransactionServer([aTransaction()]);
    await renderScreen();
    expect(await screen.findByText(L.markHelp)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: L.markOnTransaction }));

    expect(await screen.findByText("Marked as a personal transfer. It won't count towards your totals.")).toBeTruthy();
    expect(writesTo(server, "/personal-transfer").map((request) => request.method)).toEqual(["put"]);
    expect(await screen.findByText(L.marked)).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(writesTo(server, "/personal-transfer/undo")).toHaveLength(1));
    expect(JSON.parse(String(writesTo(server, "/personal-transfer/undo")[0].data))).toEqual({ forget_sender: true });
    expect(await screen.findByRole("button", { name: L.markOnTransaction })).toBeTruthy();
  });

  it("shows the working state at once and sends one mark however often it's tapped", async () => {
    startTransactionServer([aTransaction()]);
    await renderScreen();
    const button = await screen.findByRole("button", { name: L.markOnTransaction });
    const held = holdAndCountWrites();
    await fireEvent.press(button);
    await fireEvent.press(button);
    await fireEvent.press(button);
    expect(await screen.findByText(L.markOnCardPending)).toBeTruthy();
    expect(held.attempts.map((request) => request.url)).toEqual(["/transactions/t1/personal-transfer"]);
    held.release();
  });

  it("shows the server's reason when it refuses, and leaves the row as it was", async () => {
    const server = startTransactionServer([aTransaction()]);
    server.personalTransferRefusal = { status: 422, detail: "This payment was just linked to a tenant." };
    await renderScreen();
    await fireEvent.press(await screen.findByRole("button", { name: L.markOnTransaction }));
    expect(await screen.findByText("This payment was just linked to a tenant.")).toBeTruthy();
    expect(screen.getByRole("button", { name: L.markOnTransaction })).toBeTruthy();
  });

  it("says it couldn't, in its own words, when the server fails", async () => {
    const server = startTransactionServer([aTransaction()]);
    server.personalTransferRefusal = { status: 400, detail: "A developer's message" };
    await renderScreen();
    await fireEvent.press(await screen.findByRole("button", { name: L.markOnTransaction }));
    expect(await screen.findByText("I couldn't mark that as a personal transfer. Want to try again?")).toBeTruthy();
    expect(screen.queryByText("A developer's message")).toBeNull();
  });

  it("says it couldn't put it back, and leaves it marked", async () => {
    const server = startTransactionServer([aTransaction({ status: "personal_transfer" })]);
    server.personalTransferRefusal = { status: 400, detail: "A developer's message" };
    await renderScreen();
    await fireEvent.press(await screen.findByRole("button", { name: L.unmark }));
    expect(await screen.findByText("I couldn't put that back. Want to try again?")).toBeTruthy();
    expect(screen.getByText(L.marked)).toBeTruthy();
  });

  it("is offered to nobody who can only look, and not on a duplicate", async () => {
    const server = startTransactionServer([aTransaction({ status: "duplicate" })]);
    await renderScreen();
    await screen.findByText("Home Depot");
    expect(screen.queryByRole("button", { name: L.markOnTransaction })).toBeNull();

    store.dispatch(baseApi.util.resetApiState());
    server.transactions = [aTransaction()];
    server.role = "viewer";
    await renderScreen();
    expect(screen.queryByRole("button", { name: L.markOnTransaction })).toBeNull();
  });
});

describe("taking a personal transfer back", () => {
  it("puts it back and, for a named sender, also stops skipping them unless that's switched off", async () => {
    const server = startTransactionServer([aTransaction({ status: "personal_transfer", payer_name: "Test Payer" })]);
    await renderScreen();
    expect(await screen.findByText(L.marked)).toBeTruthy();
    const toggle = screen.getByLabelText(L.forgetSenderToggle("Test Payer"));
    await fireEvent(toggle, "valueChange", false);
    await fireEvent.press(screen.getByRole("button", { name: L.unmark }));

    await waitFor(() => expect(writesTo(server, "/personal-transfer/undo")).toHaveLength(1));
    expect(JSON.parse(String(writesTo(server, "/personal-transfer/undo")[0].data))).toEqual({ forget_sender: false });
    expect(await screen.findByText("Got it, that's not a personal transfer.")).toBeTruthy();
    expect(await screen.findByRole("button", { name: L.markOnTransaction })).toBeTruthy();
  });

  it("offers no sender switch when the payment named nobody", async () => {
    const server = startTransactionServer([aTransaction({ status: "personal_transfer" })]);
    await renderScreen();
    await screen.findByText(L.marked);
    expect(screen.queryByLabelText(/Also stop skipping/)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: L.unmark }));
    await waitFor(() => expect(writesTo(server, "/personal-transfer/undo")).toHaveLength(1));
    expect(JSON.parse(String(writesTo(server, "/personal-transfer/undo")[0].data))).toEqual({ forget_sender: false });
  });
});
