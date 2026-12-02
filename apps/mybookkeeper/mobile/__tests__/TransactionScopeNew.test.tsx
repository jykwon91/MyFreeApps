import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { ToastProvider } from "@platform/mobile";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Provider } from "react-redux";
import NewTransactionScreen from "../src/features/transactions/NewTransactionScreen";
import { workspaceChosen } from "../src/features/workspace/workspaceSlice";
import { session } from "../src/lib/session";
import { store } from "../src/lib/store";
import { aCategory } from "../test-support/spendingCategoriesServer";
import { startTransactionServer } from "../test-support/transactionsServer";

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
        <NewTransactionScreen />
      </ToastProvider>
    </Provider>,
  );
}

const lastPost = (requests: { method?: string; url?: string; data?: unknown }[]) =>
  JSON.parse(String(requests.filter((request) => request.method === "post" && request.url === "/transactions").at(-1)?.data)) as Record<string, unknown>;

describe("adding a transaction with a scope", () => {
  it("starts as a rental with no personal category, as the website's form does", async () => {
    const server = startTransactionServer([]);
    await renderScreen();
    await fireEvent.changeText(await screen.findByLabelText("Amount (USD), required"), "10");
    expect(screen.getByLabelText("Scope, Rental")).toBeTruthy();
    expect(screen.queryByLabelText(/^Personal category/)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Add transaction" }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(lastPost(server.requests)).toMatchObject({ transaction_scope: "rental", spending_category_id: null });
  });

  it("adds a personal transaction under a spending category, with tax reports off", async () => {
    const server = startTransactionServer([]);
    server.spendingCategories = [aCategory({ id: "c1", name: "Groceries" }), aCategory({ id: "c2", name: "Dining out" })];
    await renderScreen();
    await fireEvent.changeText(await screen.findByLabelText("Amount (USD), required"), "23.50");
    await fireEvent.press(screen.getByLabelText("Include in tax reports"));
    await fireEvent.press(screen.getByLabelText("Scope, Rental"));
    await fireEvent.press(await screen.findByRole("radio", { name: "Personal" }));
    expect(screen.queryByLabelText("Include in tax reports")).toBeNull();
    await fireEvent.press(await screen.findByLabelText("Personal category, None"));
    await fireEvent.press(await screen.findByRole("radio", { name: "Dining out" }));
    expect(screen.getByLabelText("Personal category, Dining out")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Add transaction" }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(lastPost(server.requests)).toMatchObject({
      amount: "23.50",
      transaction_scope: "personal",
      spending_category_id: "c2",
      tax_relevant: false,
    });
  });

  it("sends no category when the scope goes back to a rental or business after one was picked", async () => {
    const server = startTransactionServer([]);
    server.spendingCategories = [aCategory({ id: "c1", name: "Groceries" })];
    await renderScreen();
    await fireEvent.changeText(await screen.findByLabelText("Amount (USD), required"), "5");
    await fireEvent.press(screen.getByLabelText("Scope, Rental"));
    await fireEvent.press(await screen.findByRole("radio", { name: "Personal" }));
    await fireEvent.press(await screen.findByLabelText("Personal category, None"));
    await fireEvent.press(await screen.findByRole("radio", { name: "Groceries" }));
    await fireEvent.press(screen.getByLabelText("Scope, Personal"));
    await fireEvent.press(await screen.findByRole("radio", { name: "Business" }));
    await fireEvent.press(screen.getByRole("button", { name: "Add transaction" }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(lastPost(server.requests)).toMatchObject({ transaction_scope: "business", spending_category_id: null });
  });

  it("adds a personal transaction with no category", async () => {
    const server = startTransactionServer([]);
    await renderScreen();
    await fireEvent.changeText(await screen.findByLabelText("Amount (USD), required"), "5");
    await fireEvent.press(screen.getByLabelText("Scope, Rental"));
    await fireEvent.press(await screen.findByRole("radio", { name: "Personal" }));
    await fireEvent.press(screen.getByRole("button", { name: "Add transaction" }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(lastPost(server.requests)).toMatchObject({ transaction_scope: "personal", spending_category_id: null });
  });

  it("says so, with a retry, when the categories won't load", async () => {
    const server = startTransactionServer([]);
    server.failSpendingCategoriesWith = 500;
    await renderScreen();
    await fireEvent.press(await screen.findByLabelText("Scope, Rental"));
    await fireEvent.press(await screen.findByRole("radio", { name: "Personal" }));
    await fireEvent.press(await screen.findByLabelText(/^Personal category/));
    expect(await screen.findByText("I couldn't load your personal categories.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it("offers the property for a rental and sends the one picked", async () => {
    const server = startTransactionServer([]);
    await renderScreen();
    await fireEvent.changeText(await screen.findByLabelText("Amount (USD), required"), "5");
    await fireEvent.press(await screen.findByLabelText("Property, No property"));
    await fireEvent.press(await screen.findByRole("radio", { name: "Oak Street" }));
    await fireEvent.press(screen.getByRole("button", { name: "Add transaction" }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(lastPost(server.requests)).toMatchObject({ transaction_scope: "rental", property_id: "p1" });
  });

  it("has no property for a personal transaction, even if one was picked as a rental first", async () => {
    const server = startTransactionServer([]);
    await renderScreen();
    await fireEvent.changeText(await screen.findByLabelText("Amount (USD), required"), "5");
    await fireEvent.press(await screen.findByLabelText("Property, No property"));
    await fireEvent.press(await screen.findByRole("radio", { name: "Oak Street" }));
    await fireEvent.press(screen.getByLabelText("Scope, Rental"));
    await fireEvent.press(await screen.findByRole("radio", { name: "Personal" }));
    expect(screen.queryByLabelText(/^Property,/)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Add transaction" }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(lastPost(server.requests)).toMatchObject({ transaction_scope: "personal", property_id: null });
  });
});
