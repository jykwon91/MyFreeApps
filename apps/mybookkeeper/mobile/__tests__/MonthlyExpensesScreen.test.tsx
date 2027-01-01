import { MONTHLY_EXPENSES_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/monthlyExpensesMessages";
import api from "@platform/core/lib/api";
import { fontSize, spacing, ToastProvider } from "@platform/mobile";
import { setFontScale } from "@platform/mobile/test-support/fontScale";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { Provider } from "react-redux";
import { FIT_MONEY_GLYPH_WIDTH_EM, FIT_MONEY_LARGEST_TEXT_SCALE, FIT_MONEY_MIN_FONT_SCALE, FIT_MONEY_NARROWEST_SCREEN_WIDTH, FIT_MONEY_WORST_CASE } from "../src/constants/fitMoney";
import { MONEY_VIEWS_MESSAGES } from "../src/constants/moneyViews";
import {
  MONTHLY_EXPENSE_PAYEES_LOAD_MORE, MONTHLY_EXPENSE_PAYEES_PAGE, MONTHLY_EXPENSE_PAYMENTS_LOAD_MORE, MONTHLY_EXPENSE_PAYMENTS_PAGE,
  MONTHLY_EXPENSES_SCREEN_MESSAGES as MESSAGES, MONTHLY_EXPENSES_SKELETON_CATEGORIES, MONTHLY_EXPENSES_SKELETON_MONTHS,
} from "../src/constants/monthlyExpenses";
import MonthlyExpensesScreen from "../src/features/monthlyExpenses/MonthlyExpensesScreen";
import { store } from "../src/lib/store";
import { aDetail, anExpenses, startMoneyViewsServer } from "../test-support/moneyViewsServer";
import { resetSignedInStore } from "../test-support/renderScreen";

jest.mock("expo-router", () => ({
  useIsFocused: () => false, useFocusEffect: () => undefined,
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const originalAdapter = api.defaults.adapter;

beforeEach(() => {
  resetSignedInStore();
  jest.clearAllMocks();
  setFontScale(1);
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  jest.restoreAllMocks();
});

async function loaded() {
  await render(
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>
        <MonthlyExpensesScreen />
      </ToastProvider>
    </Provider>,
  );
  await screen.findByTestId("monthly-expenses-body");
}

function testIdsInOrder(): string[] {
  const found: string[] = [];
  const walk = (node: unknown): void => {
    if (node === null || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(walk);
    const { props, children } = node as { props?: { testID?: string }; children?: unknown };
    if (props?.testID) found.push(props.testID);
    walk(children);
  };
  walk(screen.toJSON());
  return found;
}

/** "-$1,234.56" as cents, read back from the digits shown. */
function cents(shown: string): number {
  return (shown.startsWith("-") ? -1 : 1) * Number(shown.replace(/[^0-9]/g, ""));
}

function shown(testID: string): string {
  return String(screen.getByTestId(testID).props.children);
}

async function openHeading(label: string) {
  const toggle = screen.getAllByTestId("monthly-expense-category-toggle").find((candidate) => String(candidate.props.accessibilityLabel).startsWith(`${label}, `));
  if (!toggle) throw new Error(`No heading named ${label}`);
  await fireEvent.press(toggle);
}

describe("the monthly expenses screen", () => {
  it("averages six months of all money to begin with: the average, the total, where it goes and each month, newest first", async () => {
    const server = startMoneyViewsServer();
    await loaded();
    expect(server.params.expenses).toEqual([{ range: "6m", scope: "all" }]);
    expect(shown("monthly-expenses-average-amount")).toBe("$60,000.00");
    expect(shown("monthly-expenses-total-amount")).toBe("$360,000.00");
    expect(within(screen.getByTestId("monthly-expenses-breakdown")).getAllByTestId("monthly-expense-category").map((row) => within(row).getAllByText(/Test Heading/)[0].props.children)).toEqual(["Test Heading 1", "Test Heading 2"]);
    expect(screen.getByText("60% of spending · average a month")).toBeTruthy();
    expect(testIdsInOrder().filter((id) => /^monthly-expenses-month-\d{4}-\d{2}$/.test(id))).toEqual(
      ["2026-12", "2026-11", "2026-10", "2026-09", "2026-08", "2026-07"].map((month) => `monthly-expenses-month-${month}`),
    );
  });

  it("reads a heading's average and share aloud, a negative average as minus, and a share of 0 or 100", async () => {
    startMoneyViewsServer({
      expenses: {
        "6m": anExpenses([{ month: "2026-12", total_cents: -120_000 }], {
          categories: [
            { label: "Test Heading 1", total_cents: -120_000, average_cents: -120_000, share_percent: 100 },
            { label: "Test Heading 2", total_cents: 0, average_cents: 0, share_percent: 0 },
          ],
        }),
      },
    });
    await loaded();
    const [refunds, nothing] = screen.getAllByTestId("monthly-expense-category-toggle");
    expect(refunds.props.accessibilityLabel).toMatch(/^Test Heading 1, minus .* a month, 100% of spending$/);
    expect(String(refunds.props.accessibilityLabel)).not.toContain("-$");
    expect(nothing.props.accessibilityLabel).toMatch(/^Test Heading 2, .* a month, 0% of spending$/);
    expect(refunds.props.accessibilityHint).toBe("Show the payments");
    await fireEvent.press(refunds);
    expect(screen.getAllByTestId("monthly-expense-category-toggle")[0].props.accessibilityHint).toBe("Hide the payments");
  });

  it("totals what the month rows show", async () => {
    startMoneyViewsServer({ expenses: { "6m": anExpenses([{ month: "2026-10", total_cents: 123_456_78 }, { month: "2026-11", total_cents: 0 }, { month: "2026-12", total_cents: 99_01 }]) } });
    await loaded();
    const rows = ["2026-10", "2026-11", "2026-12"].map((month) => cents(shown(`monthly-expenses-month-${month}-amount`)));
    expect(rows.reduce((sum, row) => sum + row, 0)).toBe(cents(shown("monthly-expenses-total-amount")));
    expect(String(screen.getByTestId("monthly-expenses-total").props.accessibilityLabel).startsWith(`${MSG.totalOver(3)}, `)).toBe(true);
  });

  it("asks again for the new range and scope, each keeping the other, and never shows another range's months", async () => {
    const server = startMoneyViewsServer();
    server.hold("expenses:3m");
    await loaded();
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.rangeSpoken["3m"] }));
    await screen.findByTestId("monthly-expenses-skeleton");
    expect(screen.queryByTestId("monthly-expenses-body")).toBeNull();
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.rangeSpoken["12m"] }));
    await screen.findByTestId("monthly-expenses-body");
    expect(shown("monthly-expenses-average-amount")).toBe("$50,000.00");
    await act(async () => server.release("expenses:3m"));
    expect(shown("monthly-expenses-average-amount")).toBe("$50,000.00");
    await fireEvent.press(screen.getByRole("tab", { name: MONEY_VIEWS_MESSAGES.scopeSpoken.business }));
    await screen.findByTestId("monthly-expenses-body");
    expect(server.params.expenses).toEqual([{ range: "6m", scope: "all" }, { range: "3m", scope: "all" }, { range: "12m", scope: "all" }, { range: "12m", scope: "business" }]);
  });

  it("opens a heading to who got the most and the payments, for the months and money on screen, and closes it again", async () => {
    const server = startMoneyViewsServer();
    await loaded();
    await fireEvent.press(screen.getByRole("tab", { name: MONEY_VIEWS_MESSAGES.scopeSpoken.rental }));
    await screen.findByTestId("monthly-expenses-body");
    await openHeading("Test Heading 1");
    await screen.findByTestId("monthly-expense-detail");
    expect(server.params.detail).toEqual([{ range: "6m", scope: "rental", category: "Test Heading 1" }]);
    expect(within(screen.getByTestId("monthly-expense-payees")).getAllByTestId("monthly-expense-payee")).toHaveLength(3);
    const payments = within(screen.getByTestId("monthly-expense-payments")).getAllByTestId("monthly-expense-payment");
    expect(payments).toHaveLength(3);
    expect(within(payments[0]).getByText("Dec 28, 2026 · Test Account 1 ··1234 · Test Bank")).toBeTruthy();
    expect(within(payments[0]).getByText("Test memo")).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Test Heading 1, / }).props.accessibilityState.expanded).toBe(true);
    await fireEvent.press(screen.getByRole("button", { name: /^Test Heading 1, / }));
    expect(screen.queryByTestId("monthly-expense-detail")).toBeNull();
  });

  it("names a payment with no account as such", async () => {
    startMoneyViewsServer({ details: { "6m:Test Heading 1": aDetail("Test Heading 1", "6m", 1, { transactions: [{ id: "t1", date: "2026-12-05", payee: "Test Payee 1", description: null, account_name: null, account_institution: null, account_mask: null, amount_cents: 5_000 }] }) } });
    await loaded();
    await openHeading("Test Heading 1");
    expect(await screen.findByText(`Dec 5, 2026 · ${MSG.noAccount}`)).toBeTruthy();
  });

  it("shows a page of payees and of payments, then more on request, with the count of what is left", async () => {
    startMoneyViewsServer({ details: { "6m:Test Heading 1": aDetail("Test Heading 1", "6m", 23) } });
    await loaded();
    await openHeading("Test Heading 1");
    await screen.findByTestId("monthly-expense-detail");
    const payees = within(screen.getByTestId("monthly-expense-payees"));
    const payments = within(screen.getByTestId("monthly-expense-payments"));
    expect(payees.getAllByTestId("monthly-expense-payee")).toHaveLength(MONTHLY_EXPENSE_PAYEES_PAGE);
    expect(payments.getAllByTestId("monthly-expense-payment")).toHaveLength(MONTHLY_EXPENSE_PAYMENTS_PAGE);
    expect(payees.getByText(MONTHLY_EXPENSE_PAYEES_LOAD_MORE.showingCount(MONTHLY_EXPENSE_PAYEES_PAGE, 7))).toBeTruthy();
    expect(payments.getByText(MONTHLY_EXPENSE_PAYMENTS_LOAD_MORE.showingCount(MONTHLY_EXPENSE_PAYMENTS_PAGE, 23))).toBeTruthy();
    await fireEvent.press(payments.getByRole("button", { name: MONTHLY_EXPENSE_PAYMENTS_LOAD_MORE.loadMore }));
    expect(payments.getAllByTestId("monthly-expense-payment")).toHaveLength(2 * MONTHLY_EXPENSE_PAYMENTS_PAGE);
    await fireEvent.press(payments.getByRole("button", { name: MONTHLY_EXPENSE_PAYMENTS_LOAD_MORE.loadMore }));
    expect(payments.getAllByTestId("monthly-expense-payment")).toHaveLength(23);
    expect(payments.queryByRole("button", { name: MONTHLY_EXPENSE_PAYMENTS_LOAD_MORE.loadMore })).toBeNull();
    await fireEvent.press(payees.getByRole("button", { name: MONTHLY_EXPENSE_PAYEES_LOAD_MORE.loadMore }));
    expect(payees.getAllByTestId("monthly-expense-payee")).toHaveLength(7);
  });

  it("shows a loading place for a heading's payments, then says so, and retries, if they can't load", async () => {
    const server = startMoneyViewsServer();
    server.hold("detail:6m:Test Heading 1");
    await loaded();
    await openHeading("Test Heading 1");
    await screen.findByTestId("monthly-expense-detail-skeleton");
    server.failDetailWith = 500;
    await act(async () => server.release("detail:6m:Test Heading 1"));
    await screen.findByText(MSG.detailLoadFailed);
    server.failDetailWith = null;
    await fireEvent.press(screen.getByRole("button", { name: MONEY_VIEWS_MESSAGES.tryAgain }));
    await screen.findByTestId("monthly-expense-detail");
    expect(screen.queryByText(MSG.detailLoadFailed)).toBeNull();
  });

  it("says when there are no payments under a heading", async () => {
    startMoneyViewsServer({ details: { "6m:Test Heading 1": aDetail("Test Heading 1", "6m", 0) } });
    await loaded();
    await openHeading("Test Heading 1");
    expect(await screen.findByTestId("monthly-expense-detail-empty")).toHaveTextContent(MSG.detailEmpty);
  });

  it("drops a heading's payments from a range the person has left", async () => {
    const server = startMoneyViewsServer({
      details: { "6m:Test Heading 1": aDetail("Test Heading 1", "6m", 1, { total_cents: 1 }), "3m:Test Heading 1": aDetail("Test Heading 1", "3m", 2) },
    });
    server.hold("detail:6m:Test Heading 1");
    await loaded();
    await openHeading("Test Heading 1");
    await screen.findByTestId("monthly-expense-detail-skeleton");
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.rangeSpoken["3m"] }));
    await screen.findByTestId("monthly-expenses-body");
    await act(async () => server.release("detail:6m:Test Heading 1"));
    expect(screen.queryByTestId("monthly-expense-detail")).toBeNull();
    await openHeading("Test Heading 1");
    await screen.findByTestId("monthly-expense-detail");
    expect(server.params.detail.at(-1)).toEqual({ range: "3m", scope: "all", category: "Test Heading 1" });
    expect(within(screen.getByTestId("monthly-expense-payments")).getAllByTestId("monthly-expense-payment")).toHaveLength(2);
  });

  it("shows a skeleton with the loaded body's cards and rows while it loads, and the pickers stay", async () => {
    const server = startMoneyViewsServer();
    server.hold("expenses:6m");
    await render(<Provider store={store}><MonthlyExpensesScreen /></Provider>);
    await screen.findByTestId("monthly-expenses-skeleton");
    expect(screen.getByTestId("monthly-expenses-controls")).toBeTruthy();
    const skeleton = {
      cards: testIdsInOrder().filter((id) => /^monthly-expenses-skeleton-(totals|breakdown|months)$/.test(id)).map((id) => id.replace("monthly-expenses-skeleton-", "")),
      totalRows: screen.getAllByTestId("monthly-expenses-skeleton-total-row").length,
    };
    expect(screen.getAllByTestId("monthly-expenses-skeleton-category")).toHaveLength(MONTHLY_EXPENSES_SKELETON_CATEGORIES.length);
    expect(screen.getAllByTestId("monthly-expenses-skeleton-month")).toHaveLength(MONTHLY_EXPENSES_SKELETON_MONTHS.length);
    await act(async () => server.release("expenses:6m"));
    await screen.findByTestId("monthly-expenses-body");
    const body = {
      cards: testIdsInOrder().filter((id) => /^monthly-expenses-(totals|breakdown|months)$/.test(id)).map((id) => id.replace("monthly-expenses-", "")),
      totalRows: within(screen.getByTestId("monthly-expenses-totals")).getAllByTestId(/^monthly-expenses-(average|total)$/).length,
    };
    expect(skeleton).toEqual(body);
    expect(skeleton.cards).toEqual(["totals", "breakdown", "months"]);
    expect(within(screen.getByTestId("monthly-expenses-totals")).queryByRole("header")).toBeNull();
  });

  it("says so, and retries, when the figures can't load", async () => {
    const server = startMoneyViewsServer();
    server.failExpensesWith = 500;
    await render(<Provider store={store}><MonthlyExpensesScreen /></Provider>);
    await screen.findByText(MESSAGES.loadFailedHeading);
    server.failExpensesWith = null;
    await fireEvent.press(screen.getByRole("button", { name: MONEY_VIEWS_MESSAGES.tryAgain }));
    await screen.findByTestId("monthly-expenses-body");
  });

  it("refreshes on pull and keeps what it has when the refresh fails", async () => {
    const server = startMoneyViewsServer();
    await loaded();
    server.failExpensesWith = 500;
    await act(async () => {
      await screen.getByTestId("monthly-expenses-screen").props.refreshControl.props.onRefresh();
    });
    expect(server.params.expenses).toHaveLength(2);
    expect(shown("monthly-expenses-average-amount")).toBe("$60,000.00");
  });

  it("says nothing was spent, in place of an empty breakdown", async () => {
    startMoneyViewsServer({ expenses: { "6m": anExpenses([{ month: "2026-12", total_cents: 0 }], { categories: [] }) } });
    await loaded();
    expect(screen.getByText(MSG.empty)).toBeTruthy();
    expect(screen.queryByTestId("monthly-expenses-breakdown")).toBeNull();
    expect(shown("monthly-expenses-average-amount")).toBe("$0.00");
  });

  it("keeps a heading's average on one line down to a floor that fits the longest supported amount, at the largest text size", async () => {
    setFontScale(FIT_MONEY_LARGEST_TEXT_SCALE);
    startMoneyViewsServer({ expenses: { "6m": anExpenses([{ month: "2026-12", total_cents: 99_999_999_999_999 }], { categories: [{ label: "Test Heading 1", total_cents: 99_999_999_999_999, average_cents: 99_999_999_999_999, share_percent: 100 }] }) } });
    await loaded();
    const average = screen.getByTestId("monthly-expense-category-average");
    expect(average).toHaveTextContent(FIT_MONEY_WORST_CASE.replace("-", ""));
    expect(average.props.adjustsFontSizeToFit).toBe(true);
    expect(average.props.minimumFontScale).toBe(FIT_MONEY_MIN_FONT_SCALE);
    expect(StyleSheet.flatten(average.props.style)).toMatchObject({ flexShrink: 1, minWidth: 0 });
    const room = FIT_MONEY_NARROWEST_SCREEN_WIDTH - 2 * spacing.lg - 2 * spacing.lg - 2;
    expect(FIT_MONEY_WORST_CASE.length * FIT_MONEY_GLYPH_WIDTH_EM * fontSize.md * FIT_MONEY_LARGEST_TEXT_SCALE * FIT_MONEY_MIN_FONT_SCALE).toBeLessThan(room);
  });
});
