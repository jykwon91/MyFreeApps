import { BUDGET_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/budgetMessages";
import { formatMonthLong, monthOf, shiftMonth } from "@mybookkeeper/api-client/utils/monthText";
import api from "@platform/core/lib/api";
import { ToastProvider } from "@platform/mobile";
import { SHOWN } from "@platform/mobile/test-support/shown";
import { DISCARD_MESSAGES } from "@platform/core/constants/discard";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { AccessibilityInfo, Alert } from "react-native";
import { Provider } from "react-redux";
import { BUDGET_SCREEN_MESSAGES as MESSAGES, BUDGET_WRITE_MESSAGES } from "../src/constants/budget";
import BudgetScreen from "../src/features/budget/BudgetScreen";
import { store } from "../src/lib/store";
import { aBudgetMonth, startBudgetServer, type BudgetServer } from "../test-support/budgetServer";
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
const THIS_MONTH = monthOf(new Date());

beforeEach(() => {
  mockDecimalSeparator = ".";
  resetSignedInStore();
  jest.clearAllMocks();
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  jest.restoreAllMocks();
});

/** Category 1 with a budget that has cents, so the keypad's mark shows in what the box opens with. */
function withCents(): Record<string, ReturnType<typeof aBudgetMonth>> {
  const base = aBudgetMonth();
  return { [THIS_MONTH]: aBudgetMonth({ lines: base.lines.map((line) => (line.spending_category_id === "c1" ? { ...line, budget_cents: 30_050, remaining_cents: 8_100 } : line)) }) };
}

async function openEditor(category: string, server: BudgetServer = startBudgetServer(withCents())): Promise<BudgetServer> {
  await render(
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>
        <BudgetScreen />
      </ToastProvider>
    </Provider>,
  );
  await screen.findByTestId("budget-body");
  await fireEvent.press(screen.getByTestId(`budget-line-${category}`));
  await screen.findByText(MESSAGES.sheetTitle);
  return server;
}

const amountField = () => screen.getByLabelText(labelStartingWith(MSG.amountLabel("Test Category")));
const saveButton = () => screen.getByRole("button", { name: MSG.save });
const saveState = () => saveButton().props.accessibilityState;

describe.each([{ keypad: "." as const }, { keypad: "," as const }])("setting a budget on a $keypad keypad", ({ keypad }) => {
  beforeEach(() => {
    mockDecimalSeparator = keypad;
  });

  it("opens with the amount in the keypad's own mark and two decimals, and says from which month it holds", async () => {
    await openEditor("c1");
    expect(amountField().props.value).toBe(`300${keypad}50`);
    expect(screen.getByText(MSG.appliesFrom(formatMonthLong(THIS_MONTH)))).toBeTruthy();
  });

  it("has nothing to save until the amount changes, and pressing Save then sends nothing", async () => {
    const server = await openEditor("c1");
    expect(saveState().disabled).toBe(true);
    await fireEvent.press(saveButton());
    expect(server.writes).toHaveLength(0);
  });

  it("refuses a digit typed after the opened amount instead of reading thousands, and sends nothing", async () => {
    const server = await openEditor("c1");
    await fireEvent.changeText(amountField(), `${amountField().props.value}5`);
    expect(screen.getByText(`Use dollars and cents, like 84${keypad}20.`, SHOWN)).toBeTruthy();
    expect(saveState().disabled).toBe(true);
    await fireEvent.press(saveButton());
    expect(server.writes).toHaveLength(0);
  });

  it("sends the typed amount as exact cents from the month on screen, and says it saved", async () => {
    const server = await openEditor("c1");
    await fireEvent.changeText(amountField(), `350${keypad}25`);
    expect(saveState().disabled).toBeFalsy();
    await fireEvent.press(saveButton());
    expect(await screen.findByText(MSG.saved)).toBeTruthy();
    expect(server.writes).toEqual([{ url: "/budgets/c1", body: { effective_month: THIS_MONTH, amount_cents: 35_025 } }]);
    expect(screen.queryByText(MESSAGES.sheetTitle)).toBeNull();
  });

  it("refuses a cent more than the server allows, in dollars, and sends nothing", async () => {
    const server = await openEditor("c1");
    await fireEvent.changeText(amountField(), `10000000${keypad}01`);
    expect(screen.getByText(MESSAGES.amountTooHigh)).toBeTruthy();
    expect(MESSAGES.amountTooHigh).toBe("Use $10,000,000.00 or less.");
    expect(saveState().disabled).toBe(true);
    await fireEvent.press(saveButton());
    expect(server.writes).toHaveLength(0);
  });

  it("saves exactly the most the server allows", async () => {
    const server = await openEditor("c1");
    await fireEvent.changeText(amountField(), `10000000${keypad}00`);
    expect(screen.queryByText(MESSAGES.amountTooHigh)).toBeNull();
    await fireEvent.press(saveButton());
    await screen.findByText(MSG.saved);
    expect(server.writes.map((write) => write.body.amount_cents)).toEqual([1_000_000_000]);
  });
});

describe("setting a budget", () => {
  it("opens empty for a category with no budget, and waits for an amount without a complaint", async () => {
    const server = await openEditor("c3");
    expect(amountField().props.value).toBe("");
    expect(saveState().disabled).toBe(true);
    expect(screen.queryByText(MSG.removeBudget)).toBeNull();
    await fireEvent.press(saveButton());
    expect(server.writes).toHaveLength(0);
    expect(screen.queryByRole("alert", SHOWN)).toBeNull();
  });

  it("saves a new budget typed in whole dollars", async () => {
    const server = await openEditor("c3");
    await fireEvent.changeText(amountField(), "75");
    await fireEvent.press(saveButton());
    await screen.findByText(MSG.saved);
    expect(server.writes).toEqual([{ url: "/budgets/c3", body: { effective_month: THIS_MONTH, amount_cents: 7_500 } }]);
  });

  it("refuses zero and says why, and sends nothing", async () => {
    const server = await openEditor("c3");
    await fireEvent.changeText(amountField(), "0");
    expect(screen.getByText("Enter an amount above $0.", SHOWN)).toBeTruthy();
    expect(saveState().disabled).toBe(true);
    await fireEvent.press(saveButton());
    expect(server.writes).toHaveLength(0);
  });

  it("removes a budget with a null amount from the month on screen, and says it was removed", async () => {
    const server = await openEditor("c1");
    await fireEvent.press(screen.getByRole("button", { name: MSG.removeBudget }));
    expect(await screen.findByText(MSG.removed)).toBeTruthy();
    expect(server.writes).toEqual([{ url: "/budgets/c1", body: { effective_month: THIS_MONTH, amount_cents: null } }]);
  });

  it("shows Saving... on the Save button the instant it is pressed, disables every button, and sends once on a double tap", async () => {
    const server = await openEditor("c1");
    await fireEvent.changeText(amountField(), "350");
    server.holdWrites();
    const save = saveButton();
    await fireEvent.press(save);
    const saving = await screen.findByRole("button", { name: MSG.saving });
    expect(saving.props.accessibilityState.disabled).toBe(true);
    expect(screen.getByRole("button", { name: MSG.removeBudget }).props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByRole("button", { name: MSG.removeBudget }));
    await act(async () => server.releaseWrites());
    await screen.findByText(MSG.saved);
    expect(server.writes).toHaveLength(1);
    expect(server.writes[0].body.amount_cents).toBe(35_000);
  });

  it("sends once when the keyboard's Go key is pressed twice before the screen has redrawn", async () => {
    const server = await openEditor("c1");
    await fireEvent.changeText(amountField(), "350");
    server.holdWrites();
    const field = amountField();
    await act(async () => {
      field.props.onSubmitEditing();
      field.props.onSubmitEditing();
    });
    await act(async () => server.releaseWrites());
    await screen.findByText(MSG.saved);
    expect(server.writes).toHaveLength(1);
  });

  it("shows Saving... on Remove while it is on its way, and a Save pressed then sends nothing", async () => {
    const server = await openEditor("c1");
    await fireEvent.changeText(amountField(), "350");
    server.holdWrites();
    await fireEvent.press(screen.getByRole("button", { name: MSG.removeBudget }));
    expect((await screen.findByRole("button", { name: MSG.saving })).props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(saveButton());
    await act(async () => server.releaseWrites());
    await screen.findByText(MSG.removed);
    expect(server.writes.map((write) => write.body.amount_cents)).toEqual([null]);
  });

  it.each([
    [403, BUDGET_WRITE_MESSAGES.viewOnly],
    [404, BUDGET_WRITE_MESSAGES.gone],
    [409, BUDGET_WRITE_MESSAGES.archived],
    [422, "nope"],
    // A bare 5xx can come from the proxy after the server saved, so it isn't called a failure.
    [500, BUDGET_WRITE_MESSAGES.unsure],
  ])("keeps the sheet open and says why when the server answers %i", async (status, words) => {
    const server = await openEditor("c1");
    server.failWritesWith = status;
    await fireEvent.changeText(amountField(), "350");
    await fireEvent.press(saveButton());
    expect(await screen.findByText(words)).toBeTruthy();
    expect(screen.getByText(MESSAGES.sheetTitle)).toBeTruthy();
    expect(screen.queryByText(MSG.saved)).toBeNull();
    expect(amountField().props.value).toBe("350");
    expect(saveState().disabled).toBeFalsy();
  });

  it("does not read the month out again when saving changes how many categories are over budget", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
    const next = shiftMonth(THIS_MONTH, 1);
    const server = await openEditor("c1");
    await fireEvent.press(screen.getByRole("button", { name: labelStartingWith(MESSAGES.nextMonth("")) }));
    await screen.findByTestId("budget-total-spent");
    expect(announce).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByTestId("budget-line-c3"));
    await screen.findByText(MESSAGES.sheetTitle);
    await fireEvent.changeText(amountField(), "5");
    const base = aBudgetMonth();
    server.answers[next] = aBudgetMonth({ month: next, lines: base.lines.map((line) => (line.spending_category_id === "c3" ? { ...line, budget_cents: 500, remaining_cents: -700, percent_used: 240, is_over_budget: true } : line)) });
    await fireEvent.press(saveButton());
    await screen.findByText(MSG.saved);
    await screen.findByText("2 categories over budget");
    // The toast reads its own words; the month is not read a second time.
    expect(announce.mock.calls.map(([words]) => words)).toEqual([expect.stringContaining(formatMonthLong(next)), MSG.saved]);
  });

  it("asks before throwing away a typed change when Cancel is pressed, and closes at once when nothing was typed", async () => {
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const server = await openEditor("c1");
    await fireEvent.changeText(amountField(), "350");
    await fireEvent.press(screen.getByRole("button", { name: MSG.cancel }));
    expect(alertSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByText(MESSAGES.sheetTitle)).toBeTruthy();
    await pressAlertButton(alertSpy, DISCARD_MESSAGES.discard);
    expect(screen.queryByText(MESSAGES.sheetTitle)).toBeNull();
    expect(server.writes).toHaveLength(0);
    await fireEvent.press(screen.getByTestId("budget-line-c1"));
    await screen.findByText(MESSAGES.sheetTitle);
    await fireEvent.press(screen.getByRole("button", { name: MSG.cancel }));
    expect(alertSpy).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(MESSAGES.sheetTitle)).toBeNull();
  });

  it("holds from the month on screen, not this month, when an earlier month is open", async () => {
    const server = startBudgetServer(withCents());
    const previous = shiftMonth(THIS_MONTH, -1);
    await render(
      <Provider store={store}>
        <ToastProvider bottomOffset={0}>
          <BudgetScreen />
        </ToastProvider>
      </Provider>,
    );
    await screen.findByTestId("budget-body");
    await fireEvent.press(screen.getByRole("button", { name: labelStartingWith(MESSAGES.previousMonth("")) }));
    await screen.findByText(formatMonthLong(previous));
    await screen.findByTestId("budget-body");
    await fireEvent.press(screen.getByTestId("budget-line-c3"));
    expect(await screen.findByText(MSG.appliesFrom(formatMonthLong(previous)))).toBeTruthy();
    await fireEvent.changeText(amountField(), "75");
    await fireEvent.press(saveButton());
    await screen.findByText(MSG.saved);
    expect(server.writes).toEqual([{ url: "/budgets/c3", body: { effective_month: previous, amount_cents: 7_500 } }]);
  });

  it("refreshes the screen with the budget it saved", async () => {
    const server = await openEditor("c3");
    const base = aBudgetMonth();
    server.answers[THIS_MONTH] = aBudgetMonth({
      lines: base.lines.map((line) => (line.spending_category_id === "c3" ? { ...line, budget_cents: 7_500, remaining_cents: 6_300, percent_used: 16 } : line)),
    });
    await fireEvent.changeText(amountField(), "75");
    await fireEvent.press(saveButton());
    await screen.findByText(MSG.saved);
    expect(await within(screen.getByTestId("budget-line-c3")).findByText(MSG.editBudget, SHOWN)).toBeTruthy();
    expect(within(screen.getByTestId("budget-line-c3")).queryByText(MSG.setBudget, SHOWN)).toBeNull();
  });
});
