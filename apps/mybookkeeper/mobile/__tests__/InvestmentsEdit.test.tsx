import { HOLDING_PROBLEM_MESSAGES as PROBLEM, HOLDINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/holdingsMessages";
import type { Holding } from "@mybookkeeper/api-client/types/investments/holding";
import { DISCARD_MESSAGES } from "@platform/core/constants/discard";
import api from "@platform/core/lib/api";
import { ToastProvider } from "@platform/mobile";
import { SHOWN } from "@platform/mobile/test-support/shown";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { Alert } from "react-native";
import { Provider } from "react-redux";
import { HOLDING_WRITE_MESSAGES, INVESTMENTS_SCREEN_MESSAGES as MESSAGES } from "../src/constants/investments";
import InvestmentsScreen from "../src/features/investments/InvestmentsScreen";
import { store } from "../src/lib/store";
import { aHolding, aHoldingList, startInvestmentsServer, TEST_ACCOUNT_1, TEST_ACCOUNT_2, type InvestmentsServer } from "../test-support/investmentsServer";
import { labelStartingWith } from "../test-support/labelStartingWith";
import { pressAlertButton } from "../test-support/pressAlertButton";
import { resetSignedInStore } from "../test-support/renderScreen";

let mockDecimalSeparator: "." | "," = ".";
// deviceDecimalSeparator reads the device locale through this.
jest.mock("@platform/core/utils/localeDecimalSeparator", () => ({ localeDecimalSeparator: () => mockDecimalSeparator }));
jest.mock("expo-router", () => ({
  useIsFocused: () => false, useFocusEffect: () => undefined,
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const originalAdapter = api.defaults.adapter;

beforeEach(() => {
  mockDecimalSeparator = ".";
  resetSignedInStore();
  jest.clearAllMocks();
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  jest.restoreAllMocks();
});

/** Holding 1 with decimals in every number, so the keypad's mark shows in what each box opens with, and a cost basis with cents. */
function withDecimals(): Record<string, ReturnType<typeof aHoldingList>> {
  const base = aHoldingList();
  const first: Holding = { ...base.holdings[0], quantity: "1.2340000000", price: "250.12340000", cost_basis_cents: 210_055 };
  return { all: { ...base, holdings: [first, ...base.holdings.slice(1)] } };
}

async function open() {
  await render(
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>
        <InvestmentsScreen />
      </ToastProvider>
    </Provider>,
  );
  await screen.findByTestId("investments-body");
}

async function openEditor(id = "h1", server: InvestmentsServer = startInvestmentsServer(withDecimals())): Promise<InvestmentsServer> {
  await open();
  await fireEvent.press(screen.getByTestId(`holding-${id}`));
  await screen.findByText(MSG.editTitle);
  return server;
}

async function openAdder(server: InvestmentsServer = startInvestmentsServer()): Promise<InvestmentsServer> {
  await open();
  await fireEvent.press(screen.getByRole("button", { name: MSG.add }));
  await screen.findByRole("header", { name: MSG.addTitle });
  return server;
}

const field = (label: string) => screen.getByLabelText(labelStartingWith(label));
const ticker = () => field(MSG.fieldTicker);
const quantity = () => field(MSG.fieldQuantity);
const price = () => field(MSG.fieldPrice);
const costBasis = () => field(MSG.fieldCostBasis);
const save = (name: string = MSG.saveChanges) => screen.getByRole("button", { name });
const isSaveOff = (name?: string) => Boolean(save(name).props.accessibilityState.disabled);

async function fillAdd(k: "." | ",") {
  await fireEvent.changeText(ticker(), "vti");
  await fireEvent.press(screen.getByRole("radio", { name: "ETF" }));
  await fireEvent.changeText(quantity(), `0${k}125`);
  await fireEvent.changeText(price(), `250${k}1234`);
  await fireEvent.changeText(costBasis(), `25${k}00`);
}

describe.each([{ keypad: "." as const }, { keypad: "," as const }])("editing a holding on a $keypad keypad", ({ keypad }) => {
  beforeEach(() => {
    mockDecimalSeparator = keypad;
  });

  it("opens every number in the keypad's own mark, so a share count's decimals are never thousands", async () => {
    await openEditor();
    expect(ticker().props.value).toBe("TEST1");
    expect(quantity().props.value).toBe(`1${keypad}234`);
    expect(price().props.value).toBe(`250${keypad}1234`);
    expect(costBasis().props.value).toBe(`2100${keypad}55`);
  });

  it("has nothing to save until something changes, and pressing Save then sends nothing", async () => {
    const server = await openEditor();
    expect(isSaveOff()).toBe(true);
    await fireEvent.press(save());
    expect(server.attempts).toBe(0);
  });

  it("refuses a digit typed after the opened cost basis instead of reading thousands, and sends nothing", async () => {
    const server = await openEditor();
    await fireEvent.changeText(costBasis(), `${costBasis().props.value}5`);
    expect(screen.getByText(MESSAGES.keypadNumberExample(keypad), SHOWN)).toBeTruthy();
    expect(isSaveOff()).toBe(true);
    await fireEvent.press(save());
    expect(server.attempts).toBe(0);
  });

  it("sends only the share count, read as the decimal it is, when a digit is typed after it", async () => {
    const server = await openEditor();
    await fireEvent.changeText(quantity(), `${quantity().props.value}5`);
    expect(isSaveOff()).toBe(false);
    await fireEvent.press(save());
    expect(await screen.findByText(MSG.saved)).toBeTruthy();
    expect(server.writes).toEqual([{ method: "patch", url: "/holdings/h1", body: { quantity: "1.2345" } }]);
    expect(screen.queryByText(MSG.editTitle)).toBeNull();
  });

  it("sends only the price, the cost basis in cents, or the ticker with its name, whichever changed", async () => {
    const server = await openEditor();
    await fireEvent.changeText(price(), `260${keypad}5`);
    await fireEvent.changeText(costBasis(), `2000${keypad}25`);
    await fireEvent.press(save());
    await screen.findByText(MSG.saved);
    expect(server.writes.map((write) => write.body)).toEqual([{ price: "260.5", cost_basis_cents: 200_025 }]);
  });

  it("sends a cleared cost basis as no cost basis", async () => {
    const server = await openEditor();
    await fireEvent.changeText(costBasis(), "");
    await fireEvent.press(save());
    await screen.findByText(MSG.saved);
    expect(server.writes.map((write) => write.body)).toEqual([{ cost_basis_cents: null }]);
  });

  it.each([
    ["shares with more decimals than the server keeps", () => quantity(), `1${keypad}12345678901`, PROBLEM.too_many_decimals],
    ["a price with more decimals than the server keeps", () => price(), `1${keypad}123456789`, PROBLEM.too_many_decimals],
    ["no shares", () => quantity(), "0", PROBLEM.must_be_positive],
    ["a cleared price", () => price(), "", PROBLEM.required],
    ["more shares than the server allows", () => quantity(), "1000000000001", PROBLEM.too_large],
    ["a negative price", () => price(), "-5", MESSAGES.keypadNumberExample(keypad)],
  ])("refuses %s, says why on the field, and sends nothing", async (_name, target, text, message) => {
    const server = await openEditor();
    await fireEvent.changeText(target(), text);
    expect(screen.getByText(message, SHOWN)).toBeTruthy();
    expect(isSaveOff()).toBe(true);
    await fireEvent.press(save());
    expect(server.attempts).toBe(0);
  });

  it("accepts exactly the most shares and the highest price the server allows", async () => {
    const server = await openEditor();
    await fireEvent.changeText(quantity(), "1000000000000");
    await fireEvent.changeText(price(), "1000000000");
    await fireEvent.press(save());
    await screen.findByText(MSG.saved);
    expect(server.writes.map((write) => write.body)).toEqual([{ quantity: "1000000000000", price: "1000000000" }]);
  });
});

describe.each([{ keypad: "." as const }, { keypad: "," as const }])("adding a holding on a $keypad keypad", ({ keypad }) => {
  beforeEach(() => {
    mockDecimalSeparator = keypad;
  });

  it("sends exactly what was typed, with the ticker in capitals, shares and prices as decimals and the cost basis in cents", async () => {
    const server = await openAdder();
    await fillAdd(keypad);
    expect(isSaveOff(MSG.save)).toBe(false);
    await fireEvent.press(save(MSG.save));
    expect(await screen.findByText(MSG.added)).toBeTruthy();
    expect(server.writes).toEqual([
      { method: "post", url: "/holdings", body: { financial_account_id: "a1", ticker_symbol: "VTI", name: null, security_type: "etf", quantity: "0.125", price: "250.1234", cost_basis_cents: 2_500 } },
    ]);
    expect(screen.queryByRole("header", { name: MSG.addTitle })).toBeNull();
  });

  it("refuses a cost basis with a fraction of a cent, and sends nothing", async () => {
    const server = await openAdder();
    await fillAdd(keypad);
    await fireEvent.changeText(costBasis(), `25${keypad}005`);
    expect(screen.getByText(MESSAGES.keypadNumberExample(keypad), SHOWN)).toBeTruthy();
    expect(isSaveOff(MSG.save)).toBe(true);
    await fireEvent.press(save(MSG.save));
    expect(server.attempts).toBe(0);
  });
});

describe("a share count or price typed on a comma keypad", () => {
  beforeEach(() => {
    mockDecimalSeparator = ",";
  });

  it.each(["0.125", "1.234", "12.500", "250.125"])("refuses %s, which could be thousands or a pasted decimal, and sends nothing", async (typed) => {
    const server = await openEditor();
    await fireEvent.changeText(quantity(), typed);
    expect(screen.getByText(MESSAGES.ambiguousNumber(","), SHOWN)).toBeTruthy();
    expect(isSaveOff()).toBe(true);
    await fireEvent.press(save());
    await fireEvent.changeText(quantity(), "1");
    expect(isSaveOff()).toBe(false);
    await fireEvent.changeText(price(), typed);
    expect(screen.getByText(MESSAGES.ambiguousNumber(","), SHOWN)).toBeTruthy();
    expect(isSaveOff()).toBe(true);
    expect(server.attempts).toBe(0);
  });

  it.each([["0,125", "0.125"], ["1.234.567", "1234567"], ["1.234,5", "1234.5"]])("reads %s as %s", async (typed, sent) => {
    const server = await openEditor();
    await fireEvent.changeText(quantity(), typed);
    await fireEvent.press(save());
    await screen.findByText(MSG.saved);
    expect(server.writes.map((write) => write.body)).toEqual([{ quantity: sent }]);
  });
});

describe("a share count or price typed on a dot keypad", () => {
  beforeEach(() => {
    mockDecimalSeparator = ".";
  });

  it.each([["1,000", "1000"], ["12,500", "12500"], ["1,234", "1234"], ["1,234.5", "1234.5"], ["0.125", "0.125"]])("reads %s as %s", async (typed, sent) => {
    const server = await openEditor();
    await fireEvent.changeText(quantity(), typed);
    await fireEvent.press(save());
    await screen.findByText(MSG.saved);
    expect(server.writes.map((write) => write.body)).toEqual([{ quantity: sent }]);
  });

  it.each(["0,125", "0,125,000"])("refuses %s, which can't be thousands, and sends nothing", async (typed) => {
    const server = await openEditor();
    await fireEvent.changeText(quantity(), typed);
    expect(screen.getByText(MESSAGES.keypadNumberExample("."), SHOWN)).toBeTruthy();
    expect(isSaveOff()).toBe(true);
    expect(server.attempts).toBe(0);
  });
});

describe("adding a holding", () => {
  it("opens empty with the one hand-kept account picked, says nothing about the empty boxes, and waits", async () => {
    const server = await openAdder();
    expect(screen.getByRole("radio", { name: "Test Account 1" }).props.accessibilityState.checked).toBe(true);
    expect(screen.queryByRole("radio", { name: "Test Account 2 ··1234" })).toBeNull();
    expect(ticker().props.value).toBe("");
    expect(isSaveOff(MSG.save)).toBe(true);
    await fireEvent.press(save(MSG.save));
    expect(server.attempts).toBe(0);
    expect(screen.queryByText(PROBLEM.account_required, SHOWN)).toBeNull();
    expect(screen.queryByRole("alert", SHOWN)).toBeNull();
    expect(screen.getByText(MSG.balanceHint)).toBeTruthy();
  });

  it("offers only hand-kept accounts, and picks none for the person when there are several", async () => {
    const second = { ...TEST_ACCOUNT_1, id: "a5", name: "Test Account 5" };
    startInvestmentsServer({}, [TEST_ACCOUNT_1, second, TEST_ACCOUNT_2]);
    await open();
    await fireEvent.press(screen.getByRole("button", { name: MSG.add }));
    await screen.findByRole("header", { name: MSG.addTitle });
    expect(screen.queryByRole("radio", { name: "Test Account 2 ··1234" })).toBeNull();
    expect(screen.getByRole("radio", { name: "Test Account 1" }).props.accessibilityState.checked).toBe(false);
    await fireEvent.changeText(ticker(), "VTI");
    await fireEvent.changeText(quantity(), "1");
    await fireEvent.changeText(price(), "10");
    expect(isSaveOff(MSG.save)).toBe(true);
    expect(screen.getByText(PROBLEM.account_required, SHOWN)).toBeTruthy();
    await fireEvent.press(screen.getByRole("radio", { name: "Test Account 5" }));
    expect(screen.queryByText(PROBLEM.account_required, SHOWN)).toBeNull();
    expect(isSaveOff(MSG.save)).toBe(false);
  });

  it("starts on the account the screen is narrowed to", async () => {
    const second = { ...TEST_ACCOUNT_1, id: "a5", name: "Test Account 5" };
    startInvestmentsServer({ a5: aHoldingList({ holdings: [aHolding(7, { financial_account_id: "a5", account_name: "Test Account 5" })] }) }, [TEST_ACCOUNT_1, second]);
    await open();
    await fireEvent.press(screen.getByRole("button", { name: labelStartingWith(`${MSG.accountLabel}, ${MSG.allAccounts}`) }));
    await fireEvent.press(await screen.findByRole("radio", { name: "Test Account 5" }));
    await screen.findByTestId("holding-h7");
    await fireEvent.press(screen.getByRole("button", { name: MSG.add }));
    await screen.findByRole("header", { name: MSG.addTitle });
    expect(screen.getByRole("radio", { name: "Test Account 5" }).props.accessibilityState.checked).toBe(true);
    expect(screen.queryByRole("radio", { name: "Test Account 1" })).toBeNull();
  });

  it("takes a name instead of a ticker, and says a ticker or a name is needed once either is touched", async () => {
    const server = await openAdder();
    await fireEvent.changeText(quantity(), "2");
    await fireEvent.changeText(price(), "10");
    expect(isSaveOff(MSG.save)).toBe(true);
    await fireEvent.changeText(ticker(), "x");
    await fireEvent.changeText(ticker(), "");
    expect(screen.getByText(PROBLEM.ticker_or_name, SHOWN)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText(labelStartingWith(MSG.fieldName)), "Test Fund");
    expect(screen.queryByText(PROBLEM.ticker_or_name, SHOWN)).toBeNull();
    await fireEvent.press(save(MSG.save));
    await screen.findByText(MSG.added);
    expect(server.writes[0].body).toMatchObject({ ticker_symbol: null, name: "Test Fund", security_type: "equity", cost_basis_cents: null });
  });

  it("refuses a ticker the server would, and keeps the ticker box from taking more than it allows", async () => {
    await openAdder();
    await fireEvent.changeText(ticker(), "A B");
    expect(screen.getByText(PROBLEM.ticker_format, SHOWN)).toBeTruthy();
    expect(ticker().props.maxLength).toBe(32);
    expect(ticker().props.autoCapitalize).toBe("characters");
    expect(ticker().props.autoCorrect).toBe(false);
  });

  it("opens the numeric keypad for shares, price and cost basis", async () => {
    await openAdder();
    for (const box of [quantity(), price(), costBasis()]) expect(box.props.keyboardType).toBe("decimal-pad");
  });

  it("shows Saving... on Save the instant it is pressed and disables every button", async () => {
    const server = await openAdder();
    await fillAdd(".");
    server.holdWrites();
    await fireEvent.press(save(MSG.save));
    const saving = await screen.findByRole("button", { name: MSG.saving });
    expect(saving.props.accessibilityState.disabled).toBe(true);
    await act(async () => server.releaseWrites());
    await screen.findByText(MSG.added);
    expect(server.attempts).toBe(1);
  });

  it("sends once when the keyboard's Go key is pressed twice before the screen has redrawn", async () => {
    const server = await openAdder();
    await fillAdd(".");
    server.holdWrites();
    const last = costBasis();
    await act(async () => {
      last.props.onSubmitEditing();
      last.props.onSubmitEditing();
    });
    // The refused second call must not clear "Saving..." while the first write is still in flight.
    expect(screen.getByRole("button", { name: MSG.saving })).toBeTruthy();
    await act(async () => server.releaseWrites());
    await screen.findByText(MSG.added);
    expect(server.attempts).toBe(1);
  });

  it("refreshes the list with the holding it added", async () => {
    const server = await openAdder();
    const base = aHoldingList();
    server.answers.all = { ...base, holdings: [...base.holdings, aHolding(6, { ticker_symbol: "TEST6", name: "Test Holding 6", value_cents: 9_900 })] };
    await fillAdd(".");
    await fireEvent.press(save(MSG.save));
    await screen.findByText(MSG.added);
    expect(await screen.findByTestId("holding-h6")).toBeTruthy();
  });
});

describe("a holding that couldn't be saved", () => {
  it.each([
    ["add", 403, HOLDING_WRITE_MESSAGES.viewOnly],
    ["add", 404, HOLDING_WRITE_MESSAGES.accountGone],
    ["add", 409, MSG.duplicate],
    ["add", 422, "nope"],
    // A bare 5xx, or no answer at all, can come after the server saved, so it isn't called a failure.
    ["add", 500, HOLDING_WRITE_MESSAGES.addUnsure],
    ["add", "lost", HOLDING_WRITE_MESSAGES.addUnsure],
    ["change", 403, HOLDING_WRITE_MESSAGES.viewOnly],
    ["change", 409, MSG.duplicate],
    ["change", 500, HOLDING_WRITE_MESSAGES.saveUnsure],
    ["change", "lost", HOLDING_WRITE_MESSAGES.saveUnsure],
  ] as const)("keeps the sheet and its values and says why on %s when the server answers %s", async (action, status, words) => {
    const server = action === "add" ? await openAdder() : await openEditor();
    server.failWritesWith = status;
    if (action === "add") await fillAdd(".");
    else await fireEvent.changeText(price(), "260");
    await fireEvent.press(save(action === "add" ? MSG.save : MSG.saveChanges));
    expect(await screen.findByText(words)).toBeTruthy();
    expect(screen.getByRole("header", { name: action === "add" ? MSG.addTitle : MSG.editTitle })).toBeTruthy();
    expect(screen.queryByText(MSG.added)).toBeNull();
    expect(screen.queryByText(MSG.saved)).toBeNull();
    expect(price().props.value).toBe(action === "add" ? "250.1234" : "260");
    expect(isSaveOff(action === "add" ? MSG.save : MSG.saveChanges)).toBe(false);
  });

  it("says the account is gone, and won't save to it again, when an add finds its account deleted", async () => {
    const other = { ...TEST_ACCOUNT_1, id: "a5", name: "Test Account 5" };
    const server = await openAdder(startInvestmentsServer({}, [TEST_ACCOUNT_1, other]));
    await fireEvent.press(screen.getByRole("radio", { name: "Test Account 1" }));
    await fillAdd(".");
    server.failWritesWith = 404;
    server.accounts = [other];
    await fireEvent.press(save(MSG.save));
    expect(await screen.findByText(HOLDING_WRITE_MESSAGES.accountGone)).toBeTruthy();
    await waitFor(() => expect(isSaveOff(MSG.save)).toBe(true));
  });

  it("says there is no other account to add to when the account an add found gone was the last", async () => {
    const server = await openAdder();
    await fillAdd(".");
    server.failWritesWith = 404;
    server.accounts = server.accounts.filter((account) => account.id !== TEST_ACCOUNT_1.id);
    await fireEvent.press(save(MSG.save));
    expect(await screen.findByText(HOLDING_WRITE_MESSAGES.noAccountLeft)).toBeTruthy();
  });

  it("keeps the warning that an add may have happened while the person edits, since it holds until they have checked", async () => {
    const server = await openAdder();
    await fillAdd(".");
    server.failWritesWith = 500;
    await fireEvent.press(save(MSG.save));
    expect(await screen.findByText(HOLDING_WRITE_MESSAGES.addUnsure)).toBeTruthy();
    await fireEvent.changeText(price(), "251");
    expect(screen.getByText(HOLDING_WRITE_MESSAGES.addUnsure)).toBeTruthy();
  });

  it("closes the sheet, says the holding is gone and reloads the list when a change finds it gone", async () => {
    const server = await openEditor();
    server.failWritesWith = 404;
    const reads = server.scopes.length;
    await fireEvent.changeText(price(), "260");
    await fireEvent.press(save());
    expect(await screen.findByText(HOLDING_WRITE_MESSAGES.gone)).toBeTruthy();
    expect(screen.queryByRole("header", { name: MSG.editTitle })).toBeNull();
    await waitFor(() => expect(server.scopes.length).toBeGreaterThan(reads));
  });

  it("clears what was said about a failed try as soon as the person edits again", async () => {
    const server = await openEditor();
    server.failWritesWith = 409;
    await fireEvent.changeText(price(), "260");
    await fireEvent.press(save());
    expect(await screen.findByText(MSG.duplicate)).toBeTruthy();
    await fireEvent.changeText(price(), "261");
    expect(screen.queryByText(MSG.duplicate)).toBeNull();
  });

  it("never tells the person to try again when sending it again would be refused again", () => {
    for (const refusal of [HOLDING_WRITE_MESSAGES.viewOnly, HOLDING_WRITE_MESSAGES.demo, HOLDING_WRITE_MESSAGES.gone, MSG.duplicate, HOLDING_WRITE_MESSAGES.other]) {
      expect(refusal.toLowerCase()).not.toContain("try again");
    }
    expect(HOLDING_WRITE_MESSAGES.addUnsure).toContain("Check your holdings before trying again");
  });
});

describe("removing a holding", () => {
  it("has no remove button when adding", async () => {
    await openAdder();
    expect(screen.queryByRole("button", { name: MESSAGES.removeHolding })).toBeNull();
  });

  it("asks first, then removes it, says so and closes the sheet", async () => {
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const server = await openEditor();
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.removeHolding }));
    expect(alertSpy.mock.calls[0][0]).toBe(MSG.removeTitle);
    expect(server.attempts).toBe(0);
    await pressAlertButton(alertSpy, MSG.remove);
    expect(await screen.findByText(MSG.removed)).toBeTruthy();
    expect(server.writes).toEqual([{ method: "delete", url: "/holdings/h1", body: null }]);
    expect(screen.queryByText(MSG.editTitle)).toBeNull();
  });

  it("asks once, and sends one delete, when Remove holding is tapped again while the question is still open", async () => {
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const server = await openEditor();
    const button = screen.getByRole("button", { name: MESSAGES.removeHolding });
    await fireEvent.press(button);
    await fireEvent.press(button);
    expect(alertSpy).toHaveBeenCalledTimes(1);
    await pressAlertButton(alertSpy, MSG.remove);
    await screen.findByText(MSG.removed);
    expect(server.writes.map((write) => write.method)).toEqual(["delete"]);
  });

  it("can be asked again after Keep", async () => {
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await openEditor();
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.removeHolding }));
    await pressAlertButton(alertSpy, MESSAGES.removeKeep);
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.removeHolding }));
    expect(alertSpy).toHaveBeenCalledTimes(2);
  });

  it("keeps Removing... shown while the delete runs when the confirmation's Remove is pressed twice", async () => {
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const server = await openEditor();
    server.holdWrites();
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.removeHolding }));
    await pressAlertButton(alertSpy, MSG.remove);
    await pressAlertButton(alertSpy, MSG.remove);
    expect(screen.getByRole("button", { name: MESSAGES.removing })).toBeTruthy();
    await act(async () => server.releaseWrites());
    await screen.findByText(MSG.removed);
    expect(server.attempts).toBe(1);
  });

  it("sends nothing when the person keeps it", async () => {
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const server = await openEditor();
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.removeHolding }));
    await pressAlertButton(alertSpy, MESSAGES.removeKeep);
    expect(server.attempts).toBe(0);
    expect(screen.getByText(MSG.editTitle)).toBeTruthy();
  });

  it("shows Removing... and disables Save and Remove while it is on its way", async () => {
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const server = await openEditor();
    await fireEvent.changeText(price(), "260");
    server.holdWrites();
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.removeHolding }));
    await pressAlertButton(alertSpy, MSG.remove);
    const removing = await screen.findByRole("button", { name: MESSAGES.removing });
    expect(removing.props.accessibilityState.disabled).toBe(true);
    expect(isSaveOff()).toBe(true);
    await fireEvent.press(save());
    await act(async () => server.releaseWrites());
    await screen.findByText(MSG.removed);
    expect(server.writes.map((write) => write.method)).toEqual(["delete"]);
  });

  it.each([
    [403, HOLDING_WRITE_MESSAGES.viewOnly],
    [422, "nope"],
    [400, HOLDING_WRITE_MESSAGES.removeFailed],
    [409, HOLDING_WRITE_MESSAGES.removeFailed],
    [500, HOLDING_WRITE_MESSAGES.removeUnsure],
  ])("keeps the sheet and says why, in the sheet where it can be seen, when the server answers %i", async (status, words) => {
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const server = await openEditor();
    server.failWritesWith = status;
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.removeHolding }));
    await pressAlertButton(alertSpy, MSG.remove);
    expect(await screen.findByText(words)).toBeTruthy();
    expect(within(screen.getByTestId("form-sheet")).getByText(words)).toBeTruthy();
    expect(screen.getByText(MSG.editTitle)).toBeTruthy();
    expect(screen.getByRole("button", { name: MESSAGES.removeHolding }).props.accessibilityState.disabled).toBeFalsy();
  });

  it("never says to try again for a removal the server answered with a refusal or a reason of its own", () => {
    for (const words of [HOLDING_WRITE_MESSAGES.removeFailed, HOLDING_WRITE_MESSAGES.removeRefused]) expect(words.toLowerCase()).not.toContain("try again");
  });

  it("closes the sheet, says it is gone and reloads the list when the server says it already is", async () => {
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const server = await openEditor();
    server.failWritesWith = 404;
    const reads = server.scopes.length;
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.removeHolding }));
    await pressAlertButton(alertSpy, MSG.remove);
    expect(await screen.findByText(MESSAGES.removeGone)).toBeTruthy();
    expect(screen.queryByText(MSG.editTitle)).toBeNull();
    await waitFor(() => expect(server.scopes.length).toBeGreaterThan(reads));
  });
});

describe("the holding sheet", () => {
  it("sits beside the page, not inside its scroll view, which keeps the first tap on Save from only closing the keyboard", async () => {
    await openEditor();
    const page = screen.getByTestId("investments-screen");
    expect(page.props.keyboardShouldPersistTaps).toBe("handled");
    expect(within(page).queryByRole("button", { name: MSG.saveChanges })).toBeNull();
    expect(screen.getByRole("button", { name: MSG.saveChanges })).toBeTruthy();
  });

  it("asks before throwing away a typed change when Cancel is pressed, and closes at once when nothing was typed", async () => {
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const server = await openEditor();
    await fireEvent.changeText(price(), "260");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.cancel }));
    expect(alertSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByText(MSG.editTitle)).toBeTruthy();
    await pressAlertButton(alertSpy, DISCARD_MESSAGES.discard);
    expect(screen.queryByText(MSG.editTitle)).toBeNull();
    expect(server.attempts).toBe(0);
    await fireEvent.press(screen.getByTestId("holding-h1"));
    await screen.findByText(MSG.editTitle);
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.cancel }));
    expect(alertSpy).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(MSG.editTitle)).toBeNull();
  });

  it("moves through the boxes with the keyboard's Return key and saves from the last one", async () => {
    const server = await openAdder();
    await fillAdd(".");
    expect(ticker().props.returnKeyType).toBe("next");
    expect(costBasis().props.returnKeyType).toBe("go");
    await act(async () => costBasis().props.onSubmitEditing());
    await screen.findByText(MSG.added);
    expect(server.attempts).toBe(1);
  });

  it("does not save from the last box's Return key while something is wrong", async () => {
    const server = await openAdder();
    await fillAdd(".");
    await fireEvent.changeText(price(), "");
    await act(async () => costBasis().props.onSubmitEditing());
    expect(server.attempts).toBe(0);
  });
});
