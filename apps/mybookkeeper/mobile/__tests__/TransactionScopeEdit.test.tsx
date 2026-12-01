import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { ToastProvider } from "@platform/mobile";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Provider } from "react-redux";
import TransactionEditScreen from "../src/features/transactions/TransactionEditScreen";
import { workspaceChosen } from "../src/features/workspace/workspaceSlice";
import { session } from "../src/lib/session";
import { store } from "../src/lib/store";
import { aCategory } from "../test-support/spendingCategoriesServer";
import { aTransaction, lastPatch, startTransactionServer } from "../test-support/transactionsServer";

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

beforeEach(() => {
  session.tokenStore.set("token");
  store.dispatch(baseApi.util.resetApiState());
  store.dispatch(workspaceChosen("w1"));
  jest.clearAllMocks();
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
});

async function renderScreen() {
  await render(
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>
        <TransactionEditScreen id="t1" />
      </ToastProvider>
    </Provider>,
  );
}

const groceries = aCategory({ id: "c1", name: "Groceries" });
const dining = aCategory({ id: "c2", name: "Dining out" });
const personalRow = { transaction_scope: "personal", spending_category_id: "c1", tax_relevant: false, property_id: null } as const;

describe("editing a transaction's scope", () => {
  it("offers the three scopes, and sends only the scope that changed", async () => {
    const server = startTransactionServer([aTransaction()]);
    await renderScreen();
    await fireEvent.press(await screen.findByLabelText("Scope, Rental"));
    expect(await screen.findByRole("radio", { name: "Rental" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Business" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("radio", { name: "Business" }));
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(lastPatch(server)).toEqual({ transaction_scope: "business" });
  });

  it("shows no personal category, and asks for none, until the scope is personal", async () => {
    const server = startTransactionServer([aTransaction()]);
    await renderScreen();
    await screen.findByLabelText("Scope, Rental");
    expect(screen.queryByLabelText(/^Personal category/)).toBeNull();
    expect(server.requests.some((request) => request.url === "/spending-categories")).toBe(false);
  });

  it("moves a row to personal with a category, and drops the tax and capital switches", async () => {
    const server = startTransactionServer([aTransaction()]);
    server.spendingCategories = [groceries, dining];
    await renderScreen();
    expect(await screen.findByLabelText("Include in tax reports")).toBeTruthy();
    expect(screen.getByLabelText("Capital improvement")).toBeTruthy();
    await fireEvent.press(await screen.findByLabelText("Scope, Rental"));
    await fireEvent.press(await screen.findByRole("radio", { name: "Personal" }));
    expect(screen.queryByLabelText("Include in tax reports")).toBeNull();
    expect(screen.queryByLabelText("Capital improvement")).toBeNull();
    await fireEvent.press(await screen.findByLabelText("Personal category, None"));
    await fireEvent.press(await screen.findByRole("radio", { name: "Dining out" }));
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(lastPatch(server)).toEqual({ transaction_scope: "personal", spending_category_id: "c2", property_id: null });
  });

  it("shows a personal row's category and changes it alone", async () => {
    const server = startTransactionServer([aTransaction(personalRow)]);
    server.spendingCategories = [groceries, dining];
    await renderScreen();
    await fireEvent.press(await screen.findByLabelText("Personal category, Groceries"));
    await fireEvent.press(await screen.findByRole("radio", { name: "Dining out" }));
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(lastPatch(server)).toEqual({ spending_category_id: "c2" });
  });

  it("takes the category off when None is picked", async () => {
    const server = startTransactionServer([aTransaction(personalRow)]);
    server.spendingCategories = [groceries];
    await renderScreen();
    await fireEvent.press(await screen.findByLabelText("Personal category, Groceries"));
    await fireEvent.press(await screen.findByRole("radio", { name: "None" }));
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(lastPatch(server)).toEqual({ spending_category_id: null });
  });

  it("clears the category when the row leaves personal", async () => {
    const server = startTransactionServer([aTransaction(personalRow)]);
    server.spendingCategories = [groceries];
    await renderScreen();
    await fireEvent.press(await screen.findByLabelText("Scope, Personal"));
    await fireEvent.press(await screen.findByRole("radio", { name: "Rental" }));
    expect(screen.queryByLabelText(/^Personal category/)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(lastPatch(server)).toEqual({ transaction_scope: "rental", spending_category_id: null });
  });

  it("sends nothing when a row goes personal and back", async () => {
    const server = startTransactionServer([aTransaction(personalRow)]);
    server.spendingCategories = [groceries];
    await renderScreen();
    await fireEvent.press(await screen.findByLabelText("Scope, Personal"));
    await fireEvent.press(await screen.findByRole("radio", { name: "Business" }));
    await fireEvent.press(await screen.findByLabelText("Scope, Business"));
    await fireEvent.press(await screen.findByRole("radio", { name: "Personal" }));
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(server.requests.some((request) => request.method === "patch")).toBe(false);
  });

  it("says so, with a retry, when the categories won't load", async () => {
    const server = startTransactionServer([aTransaction(personalRow)]);
    server.failSpendingCategoriesWith = 500;
    await renderScreen();
    expect(await screen.findByLabelText("Personal category, I couldn't load your personal categories.")).toBeTruthy();
    await fireEvent.press(await screen.findByLabelText(/^Personal category/));
    expect(await screen.findByRole("button", { name: "Try again" })).toBeTruthy();
    server.failSpendingCategoriesWith = null;
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("radio", { name: "None" })).toBeTruthy();
  });

  it("names a category that has since been archived", async () => {
    startTransactionServer([aTransaction(personalRow)]);
    await renderScreen();
    expect(await screen.findByLabelText("Personal category, An archived category")).toBeTruthy();
  });

  it("offers the property on a rental row and asks for none on a personal row", async () => {
    startTransactionServer([aTransaction()]);
    await renderScreen();
    expect(await screen.findByLabelText("Property, Oak Street")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Scope, Rental"));
    await fireEvent.press(await screen.findByRole("radio", { name: "Personal" }));
    expect(screen.queryByLabelText(/^Property,/)).toBeNull();
    await fireEvent.press(screen.getByLabelText("Scope, Personal"));
    await fireEvent.press(await screen.findByRole("radio", { name: "Business" }));
    expect(await screen.findByLabelText("Property, Oak Street")).toBeTruthy();
  });

  it("takes the property off a row that moves to personal, so the server is never asked to keep one", async () => {
    const server = startTransactionServer([aTransaction()]);
    await renderScreen();
    await fireEvent.press(await screen.findByLabelText("Scope, Rental"));
    await fireEvent.press(await screen.findByRole("radio", { name: "Personal" }));
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(lastPatch(server)).toEqual({ transaction_scope: "personal", property_id: null });
  });

  it("sends nothing for the property when a row goes personal and back", async () => {
    const server = startTransactionServer([aTransaction()]);
    await renderScreen();
    await fireEvent.press(await screen.findByLabelText("Scope, Rental"));
    await fireEvent.press(await screen.findByRole("radio", { name: "Personal" }));
    await fireEvent.press(await screen.findByLabelText("Scope, Personal"));
    await fireEvent.press(await screen.findByRole("radio", { name: "Rental" }));
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(server.requests.some((request) => request.method === "patch")).toBe(false);
  });
});
