import { CASH_BASIS_MESSAGES } from "@mybookkeeper/api-client/constants/cashBasisMessages";
import { PERSONAL_FINANCES_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/personalFinancesMessages";
import api from "@platform/core/lib/api";
import { ToastProvider } from "@platform/mobile";
import { setFontScale } from "@platform/mobile/test-support/fontScale";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { StyleSheet } from "react-native";
import { Provider } from "react-redux";
import { FIT_MONEY_LARGEST_TEXT_SCALE, FIT_MONEY_MIN_FONT_SCALE } from "../src/constants/fitMoney";
import { MONEY_VIEWS_MESSAGES } from "../src/constants/moneyViews";
import { PERSONAL_FINANCES_CHART_MONTHS, PERSONAL_FINANCES_SCREEN_MESSAGES as MESSAGES } from "../src/constants/personalFinances";
import PersonalFinancesScreen from "../src/features/personalFinances/PersonalFinancesScreen";
import { store } from "../src/lib/store";
import { aPersonalFinances, startPersonalFinancesServer } from "../test-support/personalFinancesServer";
import { resetSignedInStore } from "../test-support/renderScreen";

jest.mock("expo-router", () => ({
  useFocusEffect: () => undefined,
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

async function open() {
  await render(
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>
        <PersonalFinancesScreen />
      </ToastProvider>
    </Provider>,
  );
}

async function loaded() {
  await open();
  await screen.findByTestId("personal-finances-body");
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

const RANGE = `${MSG.rangeLabel}, ${MSG.allTime}`;

describe("the personal finances screen", () => {
  it("opens on all time and shows the totals, the average and what part of the expenses was loans", async () => {
    const server = startPersonalFinancesServer();
    await loaded();
    expect(server.params).toEqual([{}]);
    expect(shown("personal-finances-income-amount")).toBe("$120,000.00");
    expect(shown("personal-finances-expenses-amount")).toBe("$96,000.00");
    expect(shown("personal-finances-net-amount")).toBe("$24,000.00");
    expect(shown("personal-finances-average-amount")).toBe("$2,000.00");
    expect(screen.getByText(MSG.ofWhichLoans("$12,000.00"))).toBeTruthy();
    expect(screen.getByText(MSG.typicalMonth("$1,166.67"))).toBeTruthy();
  });

  it("says the average is across the full months when there are no one-offs, and hides the one-offs card", async () => {
    startPersonalFinancesServer({ ":": aPersonalFinances({ one_offs: [], average: { months: 1, income_cents: 1, expenses_cents: 1, net_cents: 500, typical_income_cents: 1, typical_net_cents: 500 } }) });
    await loaded();
    expect(screen.getByText(MSG.averageAcross(1))).toBeTruthy();
    expect(screen.queryByTestId("personal-finances-one-offs")).toBeNull();
  });

  it("shows income by source with the rental net under rent, and expenses by heading, each with its share", async () => {
    startPersonalFinancesServer();
    await loaded();
    expect(shown("personal-finances-income-salary-amount")).toBe("$60,000.00");
    expect(screen.getByTestId("personal-finances-income-salary")).toHaveProp("accessibilityLabel", "Salary, 60,000 dollars, 50 percent");
    expect(screen.getByTestId("personal-finances-income-rental-detail")).toHaveTextContent(MSG.rentalNet("$30,000.00", "$10,000.00"));
    const categories = within(screen.getByTestId("personal-finances-categories")).getAllByTestId("personal-finances-category");
    expect(categories.map((row) => within(row).getByText(/^Test Heading/).props.children)).toEqual(["Test Heading 1", "Test Heading 2"]);
    expect(within(categories[0]).getByText("63%")).toBeTruthy();
  });

  it("reads a loss in words, in the totals, the rental line and a one-off", async () => {
    startPersonalFinancesServer({
      ":": aPersonalFinances({
        totals: { income_cents: 1_000, expenses_cents: 6_050, mortgages_loans_cents: 0, net_cents: -5_050 },
        income_split: { salary_cents: 1_000, rental_cents: 0, rental_costs_cents: 25_000, rental_net_cents: -25_000, one_off_cents: 0, other_cents: 0 },
        one_offs: [{ transaction_id: "t1", date: "2026-06-12", payee: "Test Payee 1", amount_cents: 1_000_000 }],
      }),
    });
    await loaded();
    expect(shown("personal-finances-net-amount")).toBe("-$50.50");
    expect(screen.getByTestId("personal-finances-net")).toHaveProp("accessibilityLabel", expect.stringContaining("minus 50 dollars and 50 cents"));
    expect(screen.getByTestId("personal-finances-income-rental")).toHaveProp("accessibilityLabel", expect.stringContaining(MSG.rentalNet("minus 250 dollars", "250 dollars")));
    expect(screen.getByTestId("personal-finances-income-rental-detail")).toHaveTextContent(MSG.rentalNet("-$250.00", "$250.00"));
    expect(screen.getByTestId("personal-finances-one-off")).toHaveProp("accessibilityLabel", "Test Payee 1, Jun 12, 2026, 10,000 dollars");
  });

  it("asks again for the picked year and back to all time, and never shows another range's figures", async () => {
    const server = startPersonalFinancesServer();
    server.hold("2026-01:2026-12");
    await loaded();
    await fireEvent.press(screen.getByRole("button", { name: RANGE }));
    await fireEvent.press(await screen.findByText("2026"));
    await screen.findByTestId("personal-finances-skeleton");
    expect(screen.queryByTestId("personal-finances-body")).toBeNull();
    expect(screen.getByRole("button", { name: `${MSG.rangeLabel}, 2026` })).toBeTruthy();
    await act(async () => server.release("2026-01:2026-12"));
    await screen.findByTestId("personal-finances-body");
    await fireEvent.press(screen.getByRole("button", { name: `${MSG.rangeLabel}, 2026` }));
    await fireEvent.press(await screen.findByText(MSG.allTime));
    await screen.findByTestId("personal-finances-body");
    expect(server.params).toEqual([{}, { start: "2026-01", end: "2026-12" }]);
  });

  it("offers no year picker until a bank has brought in a year", async () => {
    startPersonalFinancesServer({ ":": aPersonalFinances({ years: [], bank_history_start: null }) });
    await open();
    await screen.findByTestId("personal-finances-controls");
    await screen.findByText(MSG.noBankTitle);
    expect(screen.queryByRole("button", { name: RANGE })).toBeNull();
  });

  it("shows a skeleton with the loaded body's cards and rows while it loads", async () => {
    const server = startPersonalFinancesServer();
    server.hold(":");
    await open();
    await screen.findByTestId("personal-finances-skeleton");
    expect(screen.getByTestId("personal-finances-controls")).toBeTruthy();
    const skeleton = {
      cards: testIdsInOrder().filter((id) => /^personal-finances-skeleton-(totals|chart|income|categories)$/.test(id)).map((id) => id.replace("personal-finances-skeleton-", "")),
      totalRows: screen.getAllByTestId("personal-finances-skeleton-total-row").length,
      incomeRows: within(screen.getByTestId("personal-finances-skeleton-income")).getAllByTestId("personal-finances-skeleton-share-row").length,
    };
    await act(async () => server.release(":"));
    await screen.findByTestId("personal-finances-body");
    const body = {
      cards: testIdsInOrder().filter((id) => ["personal-finances-totals", "personal-finances-chart-card", "personal-finances-income-split", "personal-finances-categories"].includes(id)).map((id) => id.replace("personal-finances-", "").replace("chart-card", "chart").replace("income-split", "income")),
      totalRows: screen.getAllByTestId(/^personal-finances-(income|expenses|net|average)$/).length,
      incomeRows: screen.getAllByTestId(/^personal-finances-income-(salary|rental|one-off|other)$/).length,
    };
    expect(skeleton.cards).toEqual(["totals", "chart", "income", "categories"]);
    expect(skeleton).toEqual(body);
    expect(within(screen.getByTestId("personal-finances-categories")).getAllByTestId("personal-finances-category").length).toBeGreaterThan(0);
  });

  it("says so, and retries, when the figures can't load", async () => {
    const server = startPersonalFinancesServer();
    server.failWith = 500;
    await open();
    await screen.findByText(MESSAGES.loadFailedHeading);
    server.failWith = null;
    await fireEvent.press(screen.getByRole("button", { name: MONEY_VIEWS_MESSAGES.tryAgain }));
    await screen.findByTestId("personal-finances-body");
    expect(screen.queryByText(MESSAGES.loadFailedHeading)).toBeNull();
  });

  it("refreshes on pull and keeps what it has when the refresh fails", async () => {
    const server = startPersonalFinancesServer();
    await loaded();
    server.failWith = 500;
    await act(async () => {
      await screen.getByTestId("personal-finances-screen").props.refreshControl.props.onRefresh();
    });
    expect(server.params).toHaveLength(2);
    expect(shown("personal-finances-income-amount")).toBe("$120,000.00");
  });

  it("says nothing moved, in place of an empty chart, when there is no money in or out", async () => {
    startPersonalFinancesServer({ ":": aPersonalFinances({ totals: { income_cents: 0, expenses_cents: 0, mortgages_loans_cents: 0, net_cents: 0 } }) });
    await loaded();
    expect(screen.getByText(MSG.empty)).toBeTruthy();
    expect(screen.queryByTestId("personal-finances-chart")).toBeNull();
  });

  it("with no bank connected, says so and goes to the accounts screen in the app", async () => {
    startPersonalFinancesServer({ ":": aPersonalFinances({ bank_history_start: null, years: [] }) });
    await open();
    await screen.findByText(MSG.noBankTitle);
    expect(screen.queryByTestId("personal-finances-totals")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: MSG.noBankAction }));
    expect(router.push).toHaveBeenCalledWith("/financial-accounts");
  });

  it("says where the cash view starts, as written, in any time zone", async () => {
    startPersonalFinancesServer({ ":": aPersonalFinances({ bank_history_start: "2026-03-08" }) });
    await loaded();
    expect(screen.getByTestId("cash-basis-note")).toHaveTextContent(CASH_BASIS_MESSAGES.fromBankHistory("Mar 8, 2026"));
  });

  it("links to cash flow inside the app", async () => {
    startPersonalFinancesServer();
    await loaded();
    await fireEvent.press(screen.getByRole("link", { name: MSG.seeCashFlow }));
    expect(router.push).toHaveBeenCalledWith("/cash-flow");
  });

  it("draws the latest months only when there are more than fit, and says so", async () => {
    const many = aPersonalFinances().months.concat(aPersonalFinances().months).map((month, index) => ({ ...month, month: `${2024 + Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}` }));
    startPersonalFinancesServer({ ":": aPersonalFinances({ months: [...many, ...many.slice(0, 12).map((month) => ({ ...month, month: month.month.replace("2024", "2026") }))] }) });
    await loaded();
    expect(screen.getByTestId("personal-finances-chart-capped")).toHaveTextContent(MESSAGES.chartCapped(PERSONAL_FINANCES_CHART_MONTHS, 36));
    expect(within(screen.getByTestId("personal-finances-chart")).getByLabelText(MESSAGES.chartSummary("January 2025", "December 2026"))).toBeTruthy();
  });

  it("draws every month with no note when they all fit, and reads each month with its loan part and net", async () => {
    startPersonalFinancesServer();
    await loaded();
    expect(screen.queryByTestId("personal-finances-chart-capped")).toBeNull();
    const chart = screen.getByTestId("personal-finances-chart");
    expect(within(chart).getByLabelText(MESSAGES.chartSummary("January 2026", "December 2026"))).toBeTruthy();
    expect(within(chart).getByLabelText(/^December 2026\. Income 10,000 dollars, Total expenses 8,000 dollars, Mortgages & loans 1,000 dollars of it, Net 2,000 dollars$/, { includeHiddenElements: true })).toBeTruthy();
  });

  it("keeps every row's amount shrinking on one line and the row wrapping at the largest text size", async () => {
    setFontScale(FIT_MONEY_LARGEST_TEXT_SCALE);
    startPersonalFinancesServer();
    await loaded();
    for (const id of ["personal-finances-income-amount", "personal-finances-income-salary-amount", "personal-finances-category-amount"]) {
      const amount = screen.getAllByTestId(id)[0];
      expect(amount.props.adjustsFontSizeToFit).toBe(true);
      expect(amount.props.minimumFontScale).toBe(FIT_MONEY_MIN_FONT_SCALE);
      expect(StyleSheet.flatten(amount.props.style)).toMatchObject({ flexShrink: 1, minWidth: 0 });
    }
    expect(StyleSheet.flatten(screen.getByTestId("personal-finances-net").props.style).flexWrap).toBe("wrap");
  });
});
