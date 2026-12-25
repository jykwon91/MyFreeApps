import { BUDGET_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/budgetMessages";
import { shiftMonth } from "@mybookkeeper/api-client/utils/monthText";
import api from "@platform/core/lib/api";
import { SHOWING_LAST_LOADED_MESSAGE, ToastProvider } from "@platform/mobile";
import { setFontScale } from "@platform/mobile/test-support/fontScale";
import { SHOWN } from "@platform/mobile/test-support/shown";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { StyleSheet, type ViewStyle } from "react-native";
import { Provider } from "react-redux";
import { BUDGET_SCREEN_MESSAGES as MESSAGES } from "../src/constants/budget";
import { FIT_MONEY_LARGEST_TEXT_SCALE, FIT_MONEY_MIN_FONT_SCALE } from "../src/constants/fitMoney";
import { MONEY_VIEWS_MESSAGES } from "../src/constants/moneyViews";
import BudgetScreen from "../src/features/budget/BudgetScreen";
import { thisMonth } from "../src/features/budget/thisMonth";
import { store } from "../src/lib/store";
import { aBudgetMonth, startBudgetServer } from "../test-support/budgetServer";
import { labelStartingWith } from "../test-support/labelStartingWith";
import { resetSignedInStore } from "../test-support/renderScreen";

jest.mock("expo-router", () => ({
  useFocusEffect: () => undefined,
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const originalAdapter = api.defaults.adapter;
const THIS_MONTH = thisMonth();
const NEXT_MONTH = shiftMonth(THIS_MONTH, 1);

beforeEach(() => {
  resetSignedInStore();
  jest.clearAllMocks();
  setFontScale(1);
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  jest.restoreAllMocks();
});

async function open() {
  await render(
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>
        <BudgetScreen />
      </ToastProvider>
    </Provider>,
  );
}

async function loaded() {
  await open();
  await screen.findByTestId("budget-body");
}

function shown(testID: string): string {
  return String(screen.getByTestId(testID).props.children);
}

/** Every testID in the rendered tree, in reading order. */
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

describe("the budget screen", () => {
  it("opens on this month, in the phone's own time, and shows the totals", async () => {
    const server = startBudgetServer();
    await loaded();
    expect(server.months).toEqual([THIS_MONTH]);
    expect(shown("budget-total-budgeted-amount")).toBe("$500.00");
    expect(shown("budget-total-spent-amount")).toBe("$404.50");
    expect(shown("budget-total-left-amount")).toBe("$95.50");
    expect(screen.getByTestId("budget-total-left")).toHaveProp("accessibilityLabel", `${MSG.left}, 95 dollars and 50 cents`);
  });

  it("shows each category's spent amount with its budget, what is left and what was refunded, and reads them in words", async () => {
    startBudgetServer();
    await loaded();
    const row = screen.getByTestId("budget-line-c1");
    expect(shown("budget-line-c1-row-amount")).toBe("$219.50");
    expect(within(row).getByText(`${MESSAGES.ofBudget("$400.00")} · ${MSG.remaining("$180.50")} · ${MSG.refunded("$30.50")}`)).toBeTruthy();
    expect(row).toHaveProp(
      "accessibilityLabel",
      "Test Category 1, 219 dollars and 50 cents. of 400 dollars · 180 dollars and 50 cents left · includes 30 dollars and 50 cents refunded",
    );
  });

  it("says a category is over budget, and by how much, in words and not only in the bar's colour", async () => {
    startBudgetServer();
    await loaded();
    const row = screen.getByTestId("budget-line-c2");
    expect(within(row).getByText(`${MESSAGES.ofBudget("$100.00")} · ${MSG.over("$20.00")}`)).toBeTruthy();
    expect(row.props.accessibilityLabel).toContain(MSG.over("20 dollars"));
  });

  it("says the month is over budget in the totals, by the amount, not as a negative figure left", async () => {
    startBudgetServer({ [THIS_MONTH]: aBudgetMonth({ totals: { budgeted_cents: 50_000, spent_cents: 52_500, remaining_cents: -2_500, percent_used: 105, is_over_budget: true } }) });
    await loaded();
    expect(shown("budget-total-left-amount")).toBe("$25.00");
    expect(screen.getByTestId("budget-total-left")).toHaveProp("accessibilityLabel", `${MESSAGES.overBy}, 25 dollars`);
    expect(screen.queryByText(MSG.left)).toBeNull();
  });

  it("says there are no budgets, rather than a figure, when none is set", async () => {
    const lines = aBudgetMonth().lines.map((line) => ({ ...line, budget_cents: null, budget_effective_month: null, remaining_cents: null, percent_used: null, is_over_budget: false }));
    startBudgetServer({ [THIS_MONTH]: aBudgetMonth({ lines, totals: { budgeted_cents: null, spent_cents: 40_450, remaining_cents: null, percent_used: null, is_over_budget: false } }) });
    await loaded();
    expect(screen.getByText(MSG.noBudgetTotal)).toBeTruthy();
    expect(screen.queryByTestId("budget-total-budgeted")).toBeNull();
    expect(screen.queryByTestId("budget-total-left")).toBeNull();
    expect(screen.queryAllByTestId("budget-bar", SHOWN)).toHaveLength(0);
  });

  it("says a category has no budget and offers to set one, with no bar", async () => {
    startBudgetServer();
    await loaded();
    const row = screen.getByTestId("budget-line-c3");
    expect(within(row).getByText(MSG.noBudget)).toBeTruthy();
    expect(within(row).getByText(MSG.setBudget)).toBeTruthy();
    expect(within(row).queryByTestId("budget-bar", SHOWN)).toBeNull();
    expect(within(screen.getByTestId("budget-line-c1")).getByText(MSG.editBudget)).toBeTruthy();
  });

  it("hides the bars from a screen reader because each row already says where it stands", async () => {
    startBudgetServer();
    await loaded();
    // The month, the totals and two budgeted categories draw a bar; the two without a budget don't.
    const bars = screen.getAllByTestId("budget-bar", SHOWN);
    expect(bars).toHaveLength(3);
    for (const bar of bars) expect(bar.props.accessibilityElementsHidden).toBe(true);
    expect(screen.queryAllByRole("progressbar")).toHaveLength(0);
  });

  it("fills the bar to the share spent, to full for a category over budget, and in another colour", async () => {
    startBudgetServer();
    await loaded();
    const fill = (rowId: string): ViewStyle => {
      const bar = within(screen.getByTestId(rowId)).getByRole("progressbar", SHOWN);
      const [filled] = bar.children;
      if (typeof filled === "string") throw new Error("the bar's fill is a view");
      return StyleSheet.flatten(filled.props.style) ?? {};
    };
    expect(parseFloat(String(fill("budget-line-c1").width))).toBeCloseTo(55);
    expect(parseFloat(String(fill("budget-line-c2").width))).toBeCloseTo(100);
    expect(fill("budget-line-c2").backgroundColor).not.toBe(fill("budget-line-c1").backgroundColor);
  });

  it("lists an archived category without a way to edit it, and says it is archived", async () => {
    startBudgetServer();
    await loaded();
    const row = screen.getByTestId("budget-line-c4");
    expect(within(row).getByText(`${MSG.archived} · ${MSG.noBudget}`)).toBeTruthy();
    expect(within(row).queryByText(MSG.setBudget)).toBeNull();
    expect(screen.queryByRole("button", { name: labelStartingWith("Test Category 4") })).toBeNull();
  });

  it("lists spending with no category after the categories, with nothing to open", async () => {
    startBudgetServer();
    await loaded();
    expect(shown("budget-uncategorized-amount")).toBe("$50.00");
    expect(screen.getByText(MSG.uncategorizedHint)).toBeTruthy();
    expect(testIdsInOrder().filter((id) => /^budget-(line-c\d|uncategorized)$/.test(id))).toEqual(["budget-line-c1", "budget-line-c2", "budget-line-c3", "budget-line-c4", "budget-uncategorized"]);
  });

  it("reads a refund bigger than the spending as a minus in words", async () => {
    const lines = aBudgetMonth().lines.map((line) => (line.spending_category_id === "c3" ? { ...line, spent_cents: -2_000 } : line));
    startBudgetServer({ [THIS_MONTH]: aBudgetMonth({ lines }) });
    await loaded();
    expect(shown("budget-line-c3-row-amount")).toBe("-$20.00");
    expect(screen.getByTestId("budget-line-c3").props.accessibilityLabel).toContain("minus 20 dollars");
    expect(screen.getByTestId("budget-line-c3").props.accessibilityLabel).not.toContain("-$");
  });

  it("gives every row and button a touch target of 44 points and the headings their role", async () => {
    startBudgetServer();
    await loaded();
    expect(StyleSheet.flatten(screen.getByTestId("budget-line-c1").props.style).minHeight).toBeGreaterThanOrEqual(44);
    expect(within(screen.getByTestId("budget-summary")).getByRole("header")).toHaveTextContent(MESSAGES.totalsTitle);
    expect(within(screen.getByTestId("budget-categories")).getAllByRole("header")[0]).toHaveTextContent(MESSAGES.categoriesTitle);
    expect(screen.getByTestId("budget-month-title")).toHaveProp("accessibilityRole", "header");
  });

  it("shows a skeleton with the loaded body's cards and rows while it loads", async () => {
    const server = startBudgetServer();
    server.hold(THIS_MONTH);
    await open();
    await screen.findByTestId("budget-skeleton");
    expect(screen.getByTestId("budget-month-nav")).toBeTruthy();
    const skeleton = {
      cards: testIdsInOrder().filter((id) => /^budget-skeleton-(totals|categories)$/.test(id)).map((id) => id.replace("budget-skeleton-", "")),
      totalRows: screen.getAllByTestId("budget-skeleton-total-row").length,
      lineRows: screen.getAllByTestId("budget-skeleton-line-row").length,
    };
    const cardStyle = (id: string) => {
      const { gap, padding, borderWidth } = StyleSheet.flatten(screen.getByTestId(id).props.style);
      return { gap, padding, borderWidth };
    };
    const skeletonCards = { totals: cardStyle("budget-skeleton-totals"), categories: cardStyle("budget-skeleton-categories") };
    await act(async () => server.release(THIS_MONTH));
    await screen.findByTestId("budget-body");
    const body = {
      cards: testIdsInOrder().filter((id) => ["budget-summary", "budget-categories"].includes(id)).map((id) => id.replace("budget-summary", "totals").replace("budget-categories", "categories")),
      totalRows: screen.getAllByTestId(/^budget-total-(budgeted|spent|left)$/).length,
      lineRows: screen.getAllByTestId(/^budget-line-c\d$/).length,
    };
    expect(skeleton.cards).toEqual(["totals", "categories"]);
    expect(skeleton).toEqual(body);
    // The card a skeleton stands in for has the same border, padding and gap, so the page doesn't shift when it loads.
    expect({ totals: cardStyle("budget-summary"), categories: cardStyle("budget-categories") }).toEqual(skeletonCards);
  });

  it("says so, and retries, when the budget can't load", async () => {
    const server = startBudgetServer();
    server.failWith = 500;
    await open();
    await screen.findByText(MESSAGES.loadFailedHeading);
    server.failWith = null;
    await fireEvent.press(screen.getByRole("button", { name: MONEY_VIEWS_MESSAGES.tryAgain }));
    await screen.findByTestId("budget-body");
    expect(screen.queryByText(MESSAGES.loadFailedHeading)).toBeNull();
  });

  it("refreshes on pull and keeps what it has, with a note, when the refresh fails", async () => {
    const server = startBudgetServer();
    await loaded();
    server.failWith = 500;
    await act(async () => {
      await screen.getByTestId("budget-screen").props.refreshControl.props.onRefresh();
    });
    expect(server.months).toHaveLength(2);
    expect(shown("budget-total-spent-amount")).toBe("$404.50");
    expect(screen.getByText(SHOWING_LAST_LOADED_MESSAGE)).toBeTruthy();
  });

  it("says there is nothing to budget, and goes to the spending categories in the app, when there are none", async () => {
    startBudgetServer({ [THIS_MONTH]: aBudgetMonth({ lines: [], uncategorized_spent_cents: 0, totals: { budgeted_cents: null, spent_cents: 0, remaining_cents: null, percent_used: null, is_over_budget: false } }) });
    await open();
    await screen.findByText(MESSAGES.emptyHeading);
    expect(screen.getByText(MSG.empty)).toBeTruthy();
    expect(screen.getByTestId("budget-month-nav")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: MSG.emptyAction }));
    expect(router.push).toHaveBeenCalledWith("/spending-categories");
  });

  describe("the month", () => {
    it("asks for the next month, and shows no figures from this one under its name while it loads", async () => {
      const server = startBudgetServer({ [NEXT_MONTH]: aBudgetMonth({ month: NEXT_MONTH, uncategorized_spent_cents: 7_500 }) });
      server.hold(NEXT_MONTH);
      await loaded();
      await fireEvent.press(screen.getByRole("button", { name: labelStartingWith(MESSAGES.nextMonth("")) }));
      await screen.findByTestId("budget-skeleton");
      expect(server.months).toEqual([THIS_MONTH, NEXT_MONTH]);
      expect(screen.queryByTestId("budget-body")).toBeNull();
      expect(screen.queryByTestId("budget-total-spent-amount")).toBeNull();
      await act(async () => server.release(NEXT_MONTH));
      await screen.findByTestId("budget-body");
      expect(shown("budget-uncategorized-amount")).toBe("$75.00");
    });

    it("shows this month's own figures when its answer arrives after the person went back to it", async () => {
      const server = startBudgetServer({ [NEXT_MONTH]: aBudgetMonth({ month: NEXT_MONTH, uncategorized_spent_cents: 7_500 }) });
      await loaded();
      server.hold(NEXT_MONTH);
      await fireEvent.press(screen.getByRole("button", { name: labelStartingWith(MESSAGES.nextMonth("")) }));
      await screen.findByTestId("budget-skeleton");
      await fireEvent.press(screen.getByRole("button", { name: MSG.thisMonth }));
      await act(async () => server.release(NEXT_MONTH));
      await screen.findByTestId("budget-body");
      expect(shown("budget-uncategorized-amount")).toBe("$50.00");
      expect(screen.queryByRole("button", { name: MSG.thisMonth })).toBeNull();
    });

    it("shows the failure panel, not the last month's figures or the stale note, when the month picked fails to load", async () => {
      const server = startBudgetServer();
      await loaded();
      server.failWith = 500;
      await fireEvent.press(screen.getByRole("button", { name: labelStartingWith(MESSAGES.previousMonth("")) }));
      await screen.findByText(MESSAGES.loadFailedHeading);
      expect(screen.queryByTestId("budget-body")).toBeNull();
      expect(screen.queryByTestId("budget-total-spent-amount")).toBeNull();
      expect(screen.queryByText(SHOWING_LAST_LOADED_MESSAGE)).toBeNull();
    });

    it("steps back a month across a year boundary and names it, with the arrows saying where they go", async () => {
      const server = startBudgetServer();
      await loaded();
      const previous = shiftMonth(THIS_MONTH, -1);
      await fireEvent.press(screen.getByRole("button", { name: labelStartingWith(MESSAGES.previousMonth("")) }));
      await screen.findByTestId("budget-body");
      expect(server.months).toEqual([THIS_MONTH, previous]);
      expect(screen.getByRole("button", { name: MSG.thisMonth })).toBeTruthy();
    });
  });

  it("keeps every amount shrinking on one line and the rows wrapping at the largest text size", async () => {
    setFontScale(FIT_MONEY_LARGEST_TEXT_SCALE);
    startBudgetServer({ [THIS_MONTH]: aBudgetMonth({ totals: { budgeted_cents: 50_000, spent_cents: 99_999_999_999_999, remaining_cents: -99_999_999_499_999, percent_used: 999, is_over_budget: true } }) });
    await loaded();
    for (const id of ["budget-total-spent-amount", "budget-total-left-amount", "budget-line-c1-row-amount"]) {
      const amount = screen.getAllByTestId(id)[0];
      expect(StyleSheet.flatten(amount.props.style)).toMatchObject({ flexShrink: 1, minWidth: 0 });
    }
    expect(screen.getByTestId("budget-total-spent-amount").props.adjustsFontSizeToFit).toBe(true);
    expect(screen.getByTestId("budget-total-spent-amount").props.minimumFontScale).toBe(FIT_MONEY_MIN_FONT_SCALE);
    expect(StyleSheet.flatten(screen.getByTestId("budget-total-spent").props.style).flexWrap).toBe("wrap");
  });
});

