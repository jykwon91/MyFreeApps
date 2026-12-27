import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { ToastProvider } from "@platform/mobile";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Provider } from "react-redux";
import NewTransactionScreen from "../src/features/transactions/NewTransactionScreen";
import TransactionEditScreen from "../src/features/transactions/TransactionEditScreen";
import { workspaceChosen } from "../src/features/workspace/workspaceSlice";
import { session } from "../src/lib/session";
import { store } from "../src/lib/store";
import { anAccount } from "../test-support/financialAccountsServer";
import { aTransaction, lastPatch, startTransactionServer, type FakeTransactionServer } from "../test-support/transactionsServer";

const mockBack = jest.fn();
jest.mock("expo-router", () => ({
  router: { back: () => mockBack(), canGoBack: () => true },
  usePreventRemove: jest.fn(),
}));
jest.mock("@react-native-community/datetimepicker", () => {
  const { View } = jest.requireActual("react-native");
  return { __esModule: true, default: View, DateTimePickerAndroid: { open: jest.fn() } };
});

const originalAdapter = api.defaults.adapter;
const CHECKING = "11111111-1111-4111-8111-111111111111";
const CARD = "22222222-2222-4222-8222-222222222222";
const OLD = "33333333-3333-4333-8333-333333333333";

beforeEach(() => {
  session.tokenStore.set("token");
  store.dispatch(baseApi.util.resetApiState());
  store.dispatch(workspaceChosen("w1"));
  jest.clearAllMocks();
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
});

function withAccounts(transactions = [aTransaction()]): FakeTransactionServer {
  const server = startTransactionServer(transactions);
  server.accounts = [
    anAccount({ id: CHECKING, name: "Test Checking", mask: "1111" }),
    anAccount({ id: CARD, name: "Test Card", mask: null, account_type: "credit_card", classification: "liability" }),
    anAccount({ id: OLD, name: "Test Old Account", mask: null, closed_on: "2026-01-31" }),
  ];
  return server;
}

async function renderNew() {
  await render(
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>
        <NewTransactionScreen />
      </ToastProvider>
    </Provider>,
  );
}

async function renderEdit() {
  await render(
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>
        <TransactionEditScreen id="t1" />
      </ToastProvider>
    </Provider>,
  );
}

const lastPost = (server: FakeTransactionServer) =>
  JSON.parse(String(server.requests.filter((request) => request.method === "post" && request.url === "/transactions").at(-1)?.data)) as Record<string, unknown>;

async function addWithAmount(amount: string): Promise<void> {
  await fireEvent.changeText(await screen.findByLabelText("Amount (USD), required"), amount);
}

describe("the account on a new transaction", () => {
  it("files it under the account picked, offering open accounts only", async () => {
    const server = withAccounts([]);
    await renderNew();
    await addWithAmount("12.50");
    await fireEvent.press(await screen.findByLabelText("Account, No account"));
    expect(await screen.findByRole("radio", { name: "Test Checking ··1111" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Test Card" })).toBeTruthy();
    expect(screen.queryByRole("radio", { name: "Test Old Account" })).toBeNull();
    await fireEvent.press(screen.getByRole("radio", { name: "Test Checking ··1111" }));
    expect(screen.getByLabelText("Account, Test Checking ··1111")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Add transaction" }));

    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(lastPost(server)).toMatchObject({ account_id: CHECKING, transfer_to_account_id: null });
  });

  it("sends no account when none is picked", async () => {
    const server = withAccounts([]);
    await renderNew();
    await addWithAmount("12.50");
    await fireEvent.press(screen.getByRole("button", { name: "Add transaction" }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(lastPost(server)).toMatchObject({ account_id: null, transfer_to_account_id: null });
  });

  it("names both sides of a transfer, and sends both", async () => {
    const server = withAccounts([]);
    await renderNew();
    await addWithAmount("200");
    expect(screen.queryByLabelText(/^To account/)).toBeNull();
    await fireEvent.press(screen.getByRole("tab", { name: "Transfer" }));
    await fireEvent.press(await screen.findByLabelText("From account, No account"));
    await fireEvent.press(await screen.findByRole("radio", { name: "Test Checking ··1111" }));
    await fireEvent.press(screen.getByLabelText("To account, No account"));
    await fireEvent.press(await screen.findByRole("radio", { name: "Test Card" }));
    await fireEvent.press(screen.getByRole("button", { name: "Add transaction" }));

    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(lastPost(server)).toMatchObject({ transaction_type: "transfer", account_id: CHECKING, transfer_to_account_id: CARD });
  });

  it("leaves the other side's account out of each transfer picker, since a transfer must move between two accounts", async () => {
    withAccounts([]);
    await renderNew();
    await addWithAmount("200");
    await fireEvent.press(screen.getByRole("tab", { name: "Transfer" }));
    await fireEvent.press(await screen.findByLabelText("From account, No account"));
    await fireEvent.press(await screen.findByRole("radio", { name: "Test Checking ··1111" }));
    await fireEvent.press(screen.getByLabelText("To account, No account"));
    expect(await screen.findByRole("radio", { name: "Test Card" })).toBeTruthy();
    expect(screen.queryByRole("radio", { name: "Test Checking ··1111" })).toBeNull();
  });

  it("drops a destination picked for a transfer when the type is changed back", async () => {
    const server = withAccounts([]);
    await renderNew();
    await addWithAmount("200");
    await fireEvent.press(screen.getByRole("tab", { name: "Transfer" }));
    await fireEvent.press(await screen.findByLabelText("To account, No account"));
    await fireEvent.press(await screen.findByRole("radio", { name: "Test Card" }));
    await fireEvent.press(screen.getByRole("tab", { name: "Expense" }));
    await fireEvent.press(screen.getByRole("button", { name: "Add transaction" }));

    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(lastPost(server)).toMatchObject({ transaction_type: "expense", transfer_to_account_id: null });
  });

  it("can't be picked from before the accounts load, and says when they couldn't", async () => {
    const server = withAccounts([]);
    server.failAccountsWith = 500;
    await renderNew();
    await waitFor(() => expect(screen.getByLabelText("Account, No account")).toBeEnabled());
    await fireEvent.press(screen.getByLabelText("Account, No account"));
    expect(await screen.findByText("I couldn't load your accounts.")).toBeTruthy();
    server.failAccountsWith = null;
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("radio", { name: "Test Card" })).toBeTruthy();
  });
});

describe("the account on an edited transaction", () => {
  it("opens with the account it already has, and sends only the account when that changes", async () => {
    const server = withAccounts([aTransaction({ account_id: CHECKING })]);
    await renderEdit();
    await fireEvent.press(await screen.findByLabelText("Account, Test Checking ··1111"));
    await fireEvent.press(await screen.findByRole("radio", { name: "Test Card" }));
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(lastPatch(server)).toEqual({ account_id: CARD });
  });

  it("sends nothing about accounts when they weren't touched", async () => {
    const server = withAccounts([aTransaction({ account_id: CHECKING })]);
    await renderEdit();
    await fireEvent.changeText(await screen.findByLabelText("Vendor"), "Home Hardware");
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(lastPatch(server)).toEqual({ vendor: "Home Hardware" });
  });

  it("clears the account when No account is picked", async () => {
    const server = withAccounts([aTransaction({ account_id: CHECKING })]);
    await renderEdit();
    await fireEvent.press(await screen.findByLabelText("Account, Test Checking ··1111"));
    await fireEvent.press(await screen.findByRole("radio", { name: "No account" }));
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(lastPatch(server)).toEqual({ account_id: null });
  });

  it("keeps a closed account the row already names, and offers it nowhere else", async () => {
    withAccounts([aTransaction({ account_id: OLD })]);
    await renderEdit();
    await fireEvent.press(await screen.findByLabelText("Account, Test Old Account"));
    expect(await screen.findByRole("radio", { name: "Test Old Account" })).toBeTruthy();
  });

  it("reads a deleted account as deleted instead of leaving the field looking empty", async () => {
    withAccounts([aTransaction({ account_id: "44444444-4444-4444-8444-444444444444" })]);
    await renderEdit();
    expect(await screen.findByLabelText("Account, Deleted account")).toBeTruthy();
  });

  it("clears a transfer's destination without touching where it left", async () => {
    const server = withAccounts([aTransaction({ transaction_type: "transfer", category: "transfer", account_id: CHECKING, transfer_to_account_id: CARD })]);
    await renderEdit();
    await fireEvent.press(await screen.findByLabelText("To account, Test Card"));
    await fireEvent.press(await screen.findByRole("radio", { name: "No account" }));
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(lastPatch(server)).toEqual({ transfer_to_account_id: null });
  });

  it("sends the destination cleared when a transfer is made an expense", async () => {
    const server = withAccounts([aTransaction({ transaction_type: "transfer", category: "transfer", account_id: CHECKING, transfer_to_account_id: CARD })]);
    await renderEdit();
    await fireEvent.press(await screen.findByRole("tab", { name: "Expense" }));
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(lastPatch(server)).toMatchObject({ transaction_type: "expense", transfer_to_account_id: null });
  });
});
