import { PAYEE_RULE_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/payeeRuleMessages";
import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { ToastProvider } from "@platform/mobile";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Alert } from "react-native";
import { Provider } from "react-redux";
import TransactionEditScreen from "../src/features/transactions/TransactionEditScreen";
import { workspaceChosen } from "../src/features/workspace/workspaceSlice";
import { session } from "../src/lib/session";
import { store } from "../src/lib/store";
import { appliedTo, createdRules } from "../test-support/classificationRulesServer";
import { dismissAlert, pressAlertButton } from "../test-support/pressAlertButton";
import { serveRulesBesideTransactions } from "../test-support/serveRulesBesideTransactions";
import { aTransaction, lastPatch } from "../test-support/transactionsServer";

const mockBack = jest.fn();
const mockPreventRemove = { active: false, callback: null as null | ((event: { repeat: () => void }) => void) };
jest.mock("expo-router", () => ({
  router: { back: () => mockBack(), canGoBack: () => true },
  usePreventRemove: (active: boolean, callback: (event: { repeat: () => void }) => void) => {
    mockPreventRemove.active = active;
    mockPreventRemove.callback = callback;
  },
}));
jest.mock("@react-native-community/datetimepicker", () => {
  const { View } = jest.requireActual("react-native");
  return { __esModule: true, default: View, DateTimePickerAndroid: { open: jest.fn() } };
});

const originalAdapter = api.defaults.adapter;
let alertSpy: jest.SpiedFunction<typeof Alert.alert>;

beforeEach(() => {
  session.tokenStore.set("token");
  store.dispatch(baseApi.util.resetApiState());
  store.dispatch(workspaceChosen("w1"));
  jest.clearAllMocks();
  alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  jest.restoreAllMocks();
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

async function tickAlwaysFile() {
  await fireEvent(await screen.findByRole("switch", { name: new RegExp(MSG.alwaysFileLabel) }), "valueChange", true);
}

describe("always file payments to this payee like this", () => {
  it("is hidden from someone who isn't an admin", async () => {
    const { transactions } = serveRulesBesideTransactions([aTransaction()]);
    transactions.role = "user";
    await renderScreen();
    await screen.findByLabelText("Vendor");
    expect(screen.queryByText(MSG.alwaysFileLabel)).toBeNull();
  });

  it("is hidden for a transfer", async () => {
    serveRulesBesideTransactions([aTransaction({ transaction_type: "transfer" })]);
    await renderScreen();
    await screen.findByLabelText("Vendor");
    expect(screen.queryByText(MSG.alwaysFileLabel)).toBeNull();
  });

  it("is hidden for a row with no payee", async () => {
    serveRulesBesideTransactions([aTransaction({ vendor: null })]);
    await renderScreen();
    await screen.findByLabelText("Vendor");
    expect(screen.queryByText(MSG.alwaysFileLabel)).toBeNull();
  });

  it("shows for an admin on a row with a payee", async () => {
    serveRulesBesideTransactions([aTransaction()]);
    await renderScreen();
    expect(await screen.findByText(MSG.alwaysFileLabel)).toBeTruthy();
    expect(screen.getByText(MSG.alwaysFileHint)).toBeTruthy();
  });

  it("makes a rule from the saved row, after the transaction itself saves", async () => {
    const { transactions, rules } = serveRulesBesideTransactions([aTransaction()]);
    await renderScreen();
    await fireEvent.changeText(await screen.findByLabelText("Description"), "Plywood");
    await tickAlwaysFile();
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(lastPatch(transactions)).toEqual({ description: "Plywood" });
    expect(createdRules(rules)).toEqual([{ match_type: "vendor", match_pattern: "Home Depot", category: "maintenance", transaction_scope: undefined, property_id: "p1" }]);
    expect(await screen.findByText(MSG.saved("Home Depot"))).toBeTruthy();
  });

  it("makes the rule from an untouched row too", async () => {
    const { transactions, rules } = serveRulesBesideTransactions([aTransaction()]);
    await renderScreen();
    await tickAlwaysFile();
    await fireEvent.press(await screen.findByRole("button", { name: "Save" }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(transactions.requests.filter((request) => request.method === "patch")).toHaveLength(0);
    expect(createdRules(rules)).toHaveLength(1);
  });

  it("makes no rule when it isn't ticked", async () => {
    const { rules } = serveRulesBesideTransactions([aTransaction()]);
    await renderScreen();
    await fireEvent.changeText(await screen.findByLabelText("Description"), "Plywood");
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(createdRules(rules)).toHaveLength(0);
  });

  it("keeps the transaction's save when the rule can't be saved, and says so", async () => {
    const { transactions, rules } = serveRulesBesideTransactions([aTransaction()]);
    rules.failCreatesWith = 500;
    await renderScreen();
    await fireEvent.changeText(await screen.findByLabelText("Description"), "Plywood");
    await tickAlwaysFile();
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(transactions.transactions[0].description).toBe("Plywood");
    expect(await screen.findByText(MSG.couldntSave)).toBeTruthy();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it("offers to file the past payments, and files them when told to", async () => {
    const { rules } = serveRulesBesideTransactions([aTransaction()]);
    rules.pastMatchCount = 4;
    await renderScreen();
    await tickAlwaysFile();
    await fireEvent.press(await screen.findByRole("button", { name: "Save" }));
    await waitFor(() => expect(alertSpy).toHaveBeenCalledWith(MSG.pastTitle, MSG.pastDescription(4, "Home Depot"), expect.any(Array), expect.anything()));
    expect(mockBack).not.toHaveBeenCalled();
    await pressAlertButton(alertSpy, MSG.pastConfirm(4));
    expect(await screen.findByText(MSG.applied(4, "Home Depot"))).toBeTruthy();
    expect(appliedTo(rules)).toHaveLength(1);
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
  });

  it("leaves past payments alone on Not now", async () => {
    const { rules } = serveRulesBesideTransactions([aTransaction()]);
    rules.pastMatchCount = 2;
    await renderScreen();
    await tickAlwaysFile();
    await fireEvent.press(await screen.findByRole("button", { name: "Save" }));
    await waitFor(() => expect(alertSpy).toHaveBeenCalled());
    await pressAlertButton(alertSpy, MSG.pastSkip);
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(appliedTo(rules)).toHaveLength(0);
  });

  it("asks nothing when no past payment would change", async () => {
    const { rules } = serveRulesBesideTransactions([aTransaction()]);
    rules.pastMatchCount = 0;
    await renderScreen();
    await tickAlwaysFile();
    await fireEvent.press(await screen.findByRole("button", { name: "Save" }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it("puts into the rule what the save changed, not what the row had", async () => {
    const { rules } = serveRulesBesideTransactions([aTransaction()]);
    await renderScreen();
    await fireEvent.press(await screen.findByLabelText("Category, Maintenance"));
    await fireEvent.press(await screen.findByRole("radio", { name: "Utilities" }));
    await fireEvent.press(await screen.findByLabelText("Property, Oak Street"));
    await fireEvent.press(await screen.findByRole("radio", { name: "No property" }));
    await tickAlwaysFile();
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(createdRules(rules)).toEqual([expect.objectContaining({ match_pattern: "Home Depot", category: "utilities", property_id: null })]);
  });

  it("leaves and files nothing when the question is dismissed", async () => {
    const { rules } = serveRulesBesideTransactions([aTransaction()]);
    rules.pastMatchCount = 2;
    await renderScreen();
    await tickAlwaysFile();
    await fireEvent.press(await screen.findByRole("button", { name: "Save" }));
    await waitFor(() => expect(alertSpy).toHaveBeenCalled());
    await dismissAlert(alertSpy);
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(appliedTo(rules)).toHaveLength(0);
  });

  it("stays put, without a discard question, when back is pressed while the question is up", async () => {
    const { rules } = serveRulesBesideTransactions([aTransaction()]);
    rules.pastMatchCount = 2;
    await renderScreen();
    await fireEvent.changeText(await screen.findByLabelText("Description"), "Plywood");
    await tickAlwaysFile();
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(alertSpy).toHaveBeenCalledTimes(1));
    expect(mockPreventRemove.active).toBe(true);
    await act(async () => mockPreventRemove.callback?.({ repeat: jest.fn() }));
    expect(alertSpy).toHaveBeenCalledTimes(1);
    expect(mockBack).not.toHaveBeenCalled();
  });

  it("saves once when Save is tapped twice at once", async () => {
    const { transactions, rules } = serveRulesBesideTransactions([aTransaction()]);
    await renderScreen();
    await fireEvent.changeText(await screen.findByLabelText("Description"), "Plywood");
    await tickAlwaysFile();
    const save = screen.getByRole("button", { name: "Save" });
    await Promise.all([fireEvent.press(save), fireEvent.press(save)]);
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(transactions.requests.filter((request) => request.method === "patch")).toHaveLength(1);
    expect(createdRules(rules)).toHaveLength(1);
  });
});
