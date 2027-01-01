import { MONEY_INPUT_MESSAGES } from "@mybookkeeper/api-client/constants/moneyInput";
import { PROPERTY_SPLIT_LABELS as L } from "@mybookkeeper/api-client/constants/propertySplitLabels";
import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { ToastProvider } from "@platform/mobile";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Alert } from "react-native";
import { Provider } from "react-redux";
import { PICKER_LOAD_MESSAGES } from "../src/constants/pickerLoad";
import { PROPERTY_SPLIT_MESSAGES } from "../src/constants/propertySplit";
import TransactionDetailScreen from "../src/features/transactions/TransactionDetailScreen";
import { workspaceChosen } from "../src/features/workspace/workspaceSlice";
import { session } from "../src/lib/session";
import { store } from "../src/lib/store";
import { pressAlertButton } from "../test-support/pressAlertButton";
import { aProperty, aTransaction, startTransactionServer } from "../test-support/transactionsServer";
import { writesTo } from "../test-support/writesTo";

let mockDecimalSeparator: "." | "," = ".";
// deviceDecimalSeparator reads the device locale through this.
jest.mock("@platform/core/utils/localeDecimalSeparator", () => ({ localeDecimalSeparator: () => mockDecimalSeparator }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true, setParams: jest.fn() } }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const originalAdapter = api.defaults.adapter;
const HOUSES = [aProperty({ id: "p1", name: "Oak Street" }), aProperty({ id: "p2", name: "Elm Street" }), aProperty({ id: "p3", name: "Pine Street" })];
const SPLIT_ROWS = [
  { property_id: "p1", amount: "60.00" },
  { property_id: "p2", amount: "40.00" },
];

function unsplit(overrides = {}) {
  return aTransaction({ id: "t1", amount: "100.00", property_id: null, ...overrides });
}

async function renderScreen() {
  await render(
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>
        <TransactionDetailScreen id="t1" reviewQueue={null} />
      </ToastProvider>
    </Provider>,
  );
}

async function tick(name: string) {
  await fireEvent.press(await screen.findByRole("switch", { name: L.includeAria(name) }));
}

async function openEditor() {
  await fireEvent.press(await screen.findByRole("button", { name: L.start }));
}

beforeEach(() => {
  mockDecimalSeparator = ".";
  session.tokenStore.set("token");
  store.dispatch(baseApi.util.resetApiState());
  store.dispatch(workspaceChosen("w1"));
  jest.clearAllMocks();
  jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  jest.restoreAllMocks();
});

describe.each([{ keypad: "." as const }, { keypad: "," as const }])("a split on a $keypad keypad", ({ keypad }) => {
  const SHARES = [
    { property_id: "p1", amount: "60.50" },
    { property_id: "p2", amount: "39.50" },
  ];

  it("opens the saved shares with the keypad's own mark and saves them untouched as the same amounts", async () => {
    mockDecimalSeparator = keypad;
    const server = startTransactionServer([unsplit({ property_splits: SHARES })], HOUSES);
    await renderScreen();
    await fireEvent.press(await screen.findByRole("button", { name: L.change }));
    expect(screen.getByLabelText(L.shareAmountAria("Oak Street")).props.value).toBe(`60${keypad}50`);
    expect(screen.getByLabelText(L.shareAmountAria("Elm Street")).props.value).toBe(`39${keypad}50`);
    await fireEvent.press(screen.getByRole("button", { name: L.save }));
    expect(await screen.findByText(L.saved(2))).toBeTruthy();
    expect(writesTo(server, "/property-splits")[0].body).toEqual({ shares: SHARES });
  });

  it("refuses a digit typed after an opened share instead of reading it as thousands", async () => {
    mockDecimalSeparator = keypad;
    const server = startTransactionServer([unsplit({ property_splits: SHARES })], HOUSES);
    await renderScreen();
    await fireEvent.press(await screen.findByRole("button", { name: L.change }));
    const share = screen.getByLabelText(L.shareAmountAria("Oak Street"));
    await fireEvent.changeText(share, `${share.props.value}5`);
    expect(screen.getByRole("button", { name: L.save }).props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    expect(screen.getByText(MONEY_INPUT_MESSAGES.notDollarsAndCents(keypad))).toBeTruthy();
    expect(writesTo(server, "/property-splits")).toHaveLength(0);
  });

  it("fills an even split with the keypad's own mark and still sends server amounts", async () => {
    mockDecimalSeparator = keypad;
    const server = startTransactionServer([unsplit()], HOUSES);
    await renderScreen();
    await openEditor();
    await tick("Oak Street");
    await tick("Elm Street");
    await tick("Pine Street");
    await fireEvent.press(screen.getByRole("button", { name: L.splitEvenly }));
    expect(screen.getByDisplayValue(`33${keypad}34`)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: L.save }));
    expect(await screen.findByText(L.saved(3))).toBeTruthy();
    expect(writesTo(server, "/property-splits")[0].body).toEqual({
      shares: [{ property_id: "p1", amount: "33.34" }, { property_id: "p2", amount: "33.33" }, { property_id: "p3", amount: "33.33" }],
    });
  });
});

describe("splitting a transaction across properties", () => {
  it("splits evenly across the ticked properties and saves", async () => {
    const server = startTransactionServer([unsplit()], HOUSES);
    await renderScreen();
    await openEditor();
    expect(screen.getByText(L.pickProperties)).toBeTruthy();
    await tick("Oak Street");
    await tick("Elm Street");
    await tick("Pine Street");
    await fireEvent.press(screen.getByRole("button", { name: L.splitEvenly }));
    expect(screen.getByDisplayValue("33.34")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: L.save }));
    expect(await screen.findByText(L.saved(3))).toBeTruthy();
    expect(writesTo(server, "/property-splits")).toEqual([
      {
        method: "put",
        url: "/transactions/t1/property-splits",
        body: { shares: [{ property_id: "p1", amount: "33.34" }, { property_id: "p2", amount: "33.33" }, { property_id: "p3", amount: "33.33" }] },
      },
    ]);
    expect(await screen.findByText(L.splitAcross(3))).toBeTruthy();
  });

  it("saves amounts typed by hand", async () => {
    const server = startTransactionServer([unsplit()], HOUSES);
    await renderScreen();
    await openEditor();
    await tick("Oak Street");
    await tick("Pine Street");
    await fireEvent.changeText(screen.getByLabelText(L.shareAmountAria("Oak Street")), "70");
    await fireEvent.changeText(screen.getByLabelText(L.shareAmountAria("Pine Street")), "30.00");
    expect(screen.getByText(L.assigned("$100.00", "$100.00"))).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: L.save }));
    expect(await screen.findByText(L.saved(2))).toBeTruthy();
    expect(writesTo(server, "/property-splits")[0].body).toEqual({
      shares: [{ property_id: "p1", amount: "70.00" }, { property_id: "p3", amount: "30.00" }],
    });
  });

  it("changes a saved split", async () => {
    const server = startTransactionServer([unsplit({ property_splits: SPLIT_ROWS })], HOUSES);
    await renderScreen();
    expect(await screen.findByText(L.splitAcross(2))).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: L.change }));
    expect(screen.getByDisplayValue("60.00")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText(L.shareAmountAria("Oak Street")), "55");
    await fireEvent.changeText(screen.getByLabelText(L.shareAmountAria("Elm Street")), "45");
    await fireEvent.press(screen.getByRole("button", { name: L.save }));
    expect(await screen.findByText(L.saved(2))).toBeTruthy();
    expect(writesTo(server, "/property-splits")[0].body).toEqual({
      shares: [{ property_id: "p1", amount: "55.00" }, { property_id: "p2", amount: "45.00" }],
    });
    expect(await screen.findByText("$55.00")).toBeTruthy();
  });

  it("leaves a saved split alone when the change is cancelled", async () => {
    const server = startTransactionServer([unsplit({ property_splits: SPLIT_ROWS })], HOUSES);
    await renderScreen();
    await fireEvent.press(await screen.findByRole("button", { name: L.change }));
    await fireEvent.press(screen.getByRole("button", { name: L.cancel }));
    expect(screen.getByText(L.splitAcross(2))).toBeTruthy();
    expect(writesTo(server, "/property-splits")).toEqual([]);
  });

  it("asks before removing a split, then removes it", async () => {
    const server = startTransactionServer([unsplit({ property_splits: SPLIT_ROWS })], HOUSES);
    await renderScreen();
    await fireEvent.press(await screen.findByRole("button", { name: L.remove }));
    expect(Alert.alert).toHaveBeenCalledWith(PROPERTY_SPLIT_MESSAGES.confirmRemoveTitle, L.removeHelp, expect.anything(), expect.anything());
    expect(writesTo(server, "/property-splits")).toEqual([]);
    await pressAlertButton(jest.mocked(Alert.alert), PROPERTY_SPLIT_MESSAGES.confirmRemoveAction);
    expect(await screen.findByText(L.removed)).toBeTruthy();
    expect(writesTo(server, "/property-splits").map((write) => write.method)).toEqual(["delete"]);
    expect(await screen.findByRole("button", { name: L.start })).toBeTruthy();
  });

  it("removes nothing when the question is cancelled", async () => {
    const server = startTransactionServer([unsplit({ property_splits: SPLIT_ROWS })], HOUSES);
    await renderScreen();
    await fireEvent.press(await screen.findByRole("button", { name: L.remove }));
    await pressAlertButton(jest.mocked(Alert.alert), "Cancel");
    expect(writesTo(server, "/property-splits")).toEqual([]);
    expect(screen.getByText(L.splitAcross(2))).toBeTruthy();
  });
});

describe("a split that can't be saved", () => {
  it("says how much is left and won't save until the shares add up", async () => {
    const server = startTransactionServer([unsplit()], HOUSES);
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions").mockClear().mockImplementation(() => undefined);
    await renderScreen();
    await openEditor();
    expect(announce).not.toHaveBeenCalled();
    await tick("Oak Street");
    await tick("Elm Street");
    expect(announce).toHaveBeenLastCalledWith(L.leftToAssign("$100.00"), { queue: true });
    announce.mockClear();
    await fireEvent.changeText(screen.getByLabelText(L.shareAmountAria("Oak Street")), "3");
    await fireEvent.changeText(screen.getByLabelText(L.shareAmountAria("Oak Street")), "30");
    await fireEvent.changeText(screen.getByLabelText(L.shareAmountAria("Elm Street")), "3");
    await fireEvent.changeText(screen.getByLabelText(L.shareAmountAria("Elm Street")), "30");
    expect(screen.getByText(L.leftToAssign("$40.00"))).toBeTruthy();
    expect(announce).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: L.save }));
    expect(writesTo(server, "/property-splits")).toEqual([]);
    await fireEvent.changeText(screen.getByLabelText(L.shareAmountAria("Elm Street")), "80");
    expect(screen.getByText(L.overAssigned("$10.00"))).toBeTruthy();
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith(L.overAssigned("$10.00"), { queue: true });
    expect(screen.getByRole("button", { name: L.save })).toBeDisabled();
  });

  it("won't save an unreadable or zero share", async () => {
    startTransactionServer([unsplit()], HOUSES);
    await renderScreen();
    await openEditor();
    await tick("Oak Street");
    await tick("Elm Street");
    await fireEvent.changeText(screen.getByLabelText(L.shareAmountAria("Oak Street")), "100");
    await fireEvent.changeText(screen.getByLabelText(L.shareAmountAria("Elm Street")), "abc");
    expect(screen.getByRole("button", { name: L.save })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText(L.shareAmountAria("Elm Street")), "0");
    expect(screen.getByRole("button", { name: L.save })).toBeDisabled();
  });

  it("says an unreadable share needs dollars and cents, and a zero share must be above zero", async () => {
    startTransactionServer([unsplit()], HOUSES);
    await renderScreen();
    await openEditor();
    await tick("Oak Street");
    await tick("Elm Street");
    await fireEvent.changeText(screen.getByLabelText(L.shareAmountAria("Elm Street")), "abc");
    expect(screen.getByText(/^Use dollars and cents, like 84[.,]20\.$/)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText(L.shareAmountAria("Elm Street")), "0");
    expect(screen.getByText("Enter an amount above $0.")).toBeTruthy();
  });

  it("needs two properties ticked before it offers to split evenly", async () => {
    startTransactionServer([unsplit()], HOUSES);
    await renderScreen();
    await openEditor();
    await tick("Oak Street");
    expect(screen.getByRole("button", { name: L.splitEvenly })).toBeDisabled();
  });

  it("keeps the editor open and says so when the server refuses", async () => {
    const server = startTransactionServer([unsplit()], HOUSES);
    await renderScreen();
    await openEditor();
    await tick("Oak Street");
    await tick("Elm Street");
    await fireEvent.press(screen.getByRole("button", { name: L.splitEvenly }));
    server.failWritesWith = 500;
    await fireEvent.press(screen.getByRole("button", { name: L.save }));
    expect(await screen.findByText(L.saveFailed)).toBeTruthy();
    expect(screen.getByTestId("property-split-editor")).toBeTruthy();
    expect(screen.getAllByDisplayValue("50.00")).toHaveLength(2);
  });

  it("shows the server's own reason when it refuses the shares", async () => {
    const server = startTransactionServer([unsplit()], HOUSES);
    await renderScreen();
    await openEditor();
    await tick("Oak Street");
    await tick("Elm Street");
    await fireEvent.press(screen.getByRole("button", { name: L.splitEvenly }));
    server.failWritesWith = 422;
    await fireEvent.press(screen.getByRole("button", { name: L.save }));
    expect(await screen.findByText("nope")).toBeTruthy();
  });

  it("says so when removing fails, and keeps the split", async () => {
    const server = startTransactionServer([unsplit({ property_splits: SPLIT_ROWS })], HOUSES);
    await renderScreen();
    await fireEvent.press(await screen.findByRole("button", { name: L.remove }));
    server.failWritesWith = 500;
    await pressAlertButton(jest.mocked(Alert.alert), PROPERTY_SPLIT_MESSAGES.confirmRemoveAction);
    expect(await screen.findByText(L.removeFailed)).toBeTruthy();
    expect(screen.getByText(L.splitAcross(2))).toBeTruthy();
  });
});

describe("who can split", () => {
  it("shows a viewer no way to split, change or remove", async () => {
    const server = startTransactionServer([unsplit({ property_splits: SPLIT_ROWS })], HOUSES);
    server.role = "viewer";
    await renderScreen();
    expect(await screen.findByText(/Split 2 ways/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
    for (const name of [L.start, L.change, L.remove]) expect(screen.queryByRole("button", { name })).toBeNull();
    expect(screen.queryByTestId("property-split-section")).toBeNull();
  });

  it("offers every property the workspace has, retired ones too", async () => {
    const retired = aProperty({ id: "p4", name: "Old House", is_active: false });
    const server = startTransactionServer([unsplit()], [HOUSES[0], retired]);
    await renderScreen();
    await openEditor();
    await tick("Old House");
    await tick("Oak Street");
    await fireEvent.press(screen.getByRole("button", { name: L.splitEvenly }));
    await fireEvent.press(screen.getByRole("button", { name: L.save }));
    expect(await screen.findByText(L.saved(2))).toBeTruthy();
    expect(writesTo(server, "/property-splits")[0].body).toEqual({
      shares: [{ property_id: "p1", amount: "50.00" }, { property_id: "p4", amount: "50.00" }],
    });
  });

  it("offers nothing when there is only one property to share between", async () => {
    startTransactionServer([unsplit()], [HOUSES[0]]);
    await renderScreen();
    expect(await screen.findByText("Lumber")).toBeTruthy();
    expect(screen.queryByRole("button", { name: L.start })).toBeNull();
  });

  it.each([
    ["personal", { transaction_scope: "personal" }],
    ["a transfer", { transaction_type: "transfer" }],
    ["a duplicate", { status: "duplicate" }],
  ])("offers nothing for %s", async (_label, overrides) => {
    startTransactionServer([unsplit(overrides)], HOUSES);
    await renderScreen();
    expect(await screen.findByText("Lumber")).toBeTruthy();
    expect(screen.queryByRole("button", { name: L.start })).toBeNull();
  });
});

describe("while the properties load", () => {
  it("names no share as a deleted property until it knows the names", async () => {
    const server = startTransactionServer([unsplit({ property_splits: SPLIT_ROWS })], HOUSES);
    server.failPropertiesWith = 500;
    await renderScreen();
    expect(await screen.findByText(PICKER_LOAD_MESSAGES.propertiesFailed)).toBeTruthy();
    expect(screen.queryByText(L.unassignedShare)).toBeNull();
    expect(screen.queryByRole("button", { name: L.remove })).toBeNull();
    server.failPropertiesWith = null;
    await fireEvent.press(screen.getAllByRole("button", { name: PICKER_LOAD_MESSAGES.retry })[0]);
    expect(await screen.findByText(L.splitAcross(2))).toBeTruthy();
    expect(screen.getByText("Oak Street")).toBeTruthy();
  });

  it("offers no split when the properties couldn't load for an unsplit transaction", async () => {
    const server = startTransactionServer([unsplit()], HOUSES);
    server.failPropertiesWith = 500;
    await renderScreen();
    expect(await screen.findByText("Lumber")).toBeTruthy();
    expect(screen.queryByRole("button", { name: L.start })).toBeNull();
  });
});
