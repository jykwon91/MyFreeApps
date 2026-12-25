import { CASH_FLOW_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/cashFlowMessages";
import { CASH_BASIS_MESSAGES } from "@mybookkeeper/api-client/constants/cashBasisMessages";
import api from "@platform/core/lib/api";
import { fontSize, spacing, ToastProvider } from "@platform/mobile";
import { setFontScale } from "@platform/mobile/test-support/fontScale";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { Provider } from "react-redux";
import { CASH_FLOW_LOAD_MORE_MESSAGES, CASH_FLOW_MONTHS_PAGE, CASH_FLOW_SCREEN_MESSAGES as MESSAGES, CASH_FLOW_SKELETON_MONTHS, CASH_FLOW_SKELETON_TILES } from "../src/constants/cashFlow";
import { FIT_MONEY_GLYPH_WIDTH_EM, FIT_MONEY_LARGEST_TEXT_SCALE, FIT_MONEY_MIN_FONT_SCALE, FIT_MONEY_NARROWEST_SCREEN_WIDTH, FIT_MONEY_WORST_CASE } from "../src/constants/fitMoney";
import { MONEY_VIEWS_MESSAGES } from "../src/constants/moneyViews";
import CashFlowScreen from "../src/features/cashFlow/CashFlowScreen";
import { store } from "../src/lib/store";
import { aCashFlow, aCashFlowMonth, anAccount, monthsEndingDecember, startMoneyViewsServer } from "../test-support/moneyViewsServer";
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

async function loaded() {
  await render(
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>
        <CashFlowScreen />
      </ToastProvider>
    </Provider>,
  );
  await screen.findByTestId("cash-flow-body");
}

/** "-$1,234.56" as cents: read back from the digits shown, so what a person sees is what is summed. */
function cents(shown: string): number {
  const digits = shown.replace(/[^0-9]/g, "");
  return (shown.startsWith("-") ? -1 : 1) * Number(digits);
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

function shown(testID: string): string {
  return String(screen.getByTestId(testID).props.children);
}

describe("the cash flow screen", () => {
  it("asks for six months of all money to begin with, and shows the totals and the months newest first", async () => {
    const server = startMoneyViewsServer();
    await loaded();
    expect(server.params.cashFlow).toEqual([{ range: "6m", scope: "all" }]);
    expect(shown("cash-flow-total-in-amount")).toBe("$615,000.00");
    expect(shown("cash-flow-total-out-amount")).toBe("$487,500.00");
    expect(shown("cash-flow-total-loans-amount")).toBe("$60,000.00");
    expect(shown("cash-flow-total-net-amount")).toBe("$127,500.00");
    const months = within(screen.getByTestId("cash-flow-months")).getAllByTestId("cash-flow-month");
    expect(months.map((month) => within(month).getByRole("header").props.children)).toEqual(["December 2026", "November 2026", "October 2026", "September 2026", "August 2026", "July 2026"]);
  });

  it("totals what the month rows show: every total is the sum of its column, whichever range", async () => {
    startMoneyViewsServer({
      cashFlow: { "6m": aCashFlow([aCashFlowMonth("2026-10", 12_345_67, 9_876_54, 1_111_11), aCashFlowMonth("2026-11", 0, 33_33, 0), aCashFlowMonth("2026-12", 1, 100_000_00, 5_00)]) },
    });
    await loaded();
    for (const column of ["in", "out", "loans", "net"] as const) {
      const rows = ["2026-10", "2026-11", "2026-12"].map((month) => cents(shown(`cash-flow-month-${month}-${column}-amount`)));
      expect(rows.reduce((sum, row) => sum + row, 0)).toBe(cents(shown(`cash-flow-total-${column}-amount`)));
    }
    expect(shown("cash-flow-month-2026-12-net-amount")).toBe("-$99,999.99");
  });

  it("asks again for the new range, scope and account, each change keeping the others, and never shows another range's months", async () => {
    const server = startMoneyViewsServer({ accounts: [anAccount({ id: "a1", name: "Test Account 1", mask: "1234" })] });
    await loaded();
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.rangeSpoken["12m"] }));
    await screen.findAllByTestId("cash-flow-month");
    expect(within(screen.getByTestId("cash-flow-months")).getAllByTestId("cash-flow-month")).toHaveLength(CASH_FLOW_MONTHS_PAGE);
    await fireEvent.press(screen.getByRole("tab", { name: MONEY_VIEWS_MESSAGES.scopeSpoken.rental }));
    await screen.findByTestId("cash-flow-body");
    await fireEvent.press(await screen.findByRole("button", { name: new RegExp(MSG.accountLabel) }));
    await fireEvent.press(await screen.findByText("Test Account 1 ··1234"));
    await screen.findByTestId("cash-flow-body");
    expect(server.params.cashFlow).toEqual([
      { range: "6m", scope: "all" },
      { range: "12m", scope: "all" },
      { range: "12m", scope: "rental" },
      { range: "12m", scope: "rental", account_id: "a1" },
    ]);
  });

  it("drops an answer for a range the person has left: a slow 12 months never lands under Year to date", async () => {
    const server = startMoneyViewsServer();
    server.hold("cash-flow:12m");
    await loaded();
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.rangeSpoken["12m"] }));
    await screen.findByTestId("cash-flow-skeleton");
    expect(screen.queryByTestId("cash-flow-body")).toBeNull();
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.rangeSpoken.ytd }));
    await screen.findByTestId("cash-flow-body");
    expect(shown("cash-flow-total-in-amount")).toBe("$1,146,000.00");
    await act(async () => server.release("cash-flow:12m"));
    expect(shown("cash-flow-total-in-amount")).toBe("$1,146,000.00");
    expect(screen.getByRole("tab", { name: MESSAGES.rangeSpoken.ytd }).props.accessibilityState.selected).toBe(true);
  });

  it("shows a skeleton shaped like the loaded body while it loads, and the pickers stay", async () => {
    const server = startMoneyViewsServer();
    server.hold("cash-flow:6m");
    await render(<Provider store={store}><CashFlowScreen /></Provider>);
    await screen.findByTestId("cash-flow-skeleton");
    expect(screen.getByTestId("cash-flow-controls")).toBeTruthy();
    expect(testIdsInOrder().filter((id) => id.startsWith("cash-flow-skeleton-") && id !== "cash-flow-skeleton-total-row")).toEqual([
      "cash-flow-skeleton-totals",
      "cash-flow-skeleton-chart",
      ...CASH_FLOW_SKELETON_MONTHS.map(() => "cash-flow-skeleton-month"),
    ]);
    expect(screen.getAllByTestId("cash-flow-skeleton-total-row")).toHaveLength(CASH_FLOW_SKELETON_TILES.length);
    await act(async () => server.release("cash-flow:6m"));
    await screen.findByTestId("cash-flow-body");
  });

  it("has as many total rows when loaded as its skeleton holds places", async () => {
    startMoneyViewsServer();
    await loaded();
    expect(screen.getAllByTestId(/^cash-flow-total-(in|out|loans|net)$/)).toHaveLength(CASH_FLOW_SKELETON_TILES.length);
    expect(testIdsInOrder().filter((id) => ["cash-flow-totals", "cash-flow-chart-card", "cash-flow-months"].includes(id))).toEqual(["cash-flow-totals", "cash-flow-chart-card", "cash-flow-months"]);
  });

  it("says so, and retries, when the figures can't load", async () => {
    const server = startMoneyViewsServer();
    server.failCashFlowWith = 500;
    await render(<Provider store={store}><CashFlowScreen /></Provider>);
    await screen.findByText(MESSAGES.loadFailedHeading);
    server.failCashFlowWith = null;
    await fireEvent.press(screen.getByRole("button", { name: MONEY_VIEWS_MESSAGES.tryAgain }));
    await screen.findByTestId("cash-flow-body");
    expect(screen.queryByText(MESSAGES.loadFailedHeading)).toBeNull();
  });

  it("refreshes on pull and keeps what it has when the refresh fails", async () => {
    const server = startMoneyViewsServer();
    await loaded();
    server.failCashFlowWith = 500;
    await act(async () => {
      await screen.getByTestId("cash-flow-screen").props.refreshControl.props.onRefresh();
    });
    expect(server.params.cashFlow).toHaveLength(2);
    expect(shown("cash-flow-total-in-amount")).toBe("$615,000.00");
  });

  it("says nothing moved, in place of an empty chart, when there is no money in or out", async () => {
    startMoneyViewsServer({ cashFlow: { "6m": aCashFlow([aCashFlowMonth("2026-11", 0, 0), aCashFlowMonth("2026-12", 0, 0)]) } });
    await loaded();
    expect(screen.getByText(MESSAGES.emptyHeading)).toBeTruthy();
    expect(screen.queryByTestId("cash-flow-chart")).toBeNull();
    expect(shown("cash-flow-total-net-amount")).toBe("$0.00");
  });

  it("says where the cash view starts, or that every entry counts when no bank is connected", async () => {
    startMoneyViewsServer({ cashFlow: { "6m": aCashFlow(monthsEndingDecember(2), { bank_history_start: null }) } });
    await loaded();
    expect(screen.getByTestId("cash-basis-note")).toHaveTextContent(CASH_BASIS_MESSAGES.noBankHistory);
  });

  it("names the day the bank history starts as written, in any time zone", async () => {
    startMoneyViewsServer({ cashFlow: { "6m": aCashFlow(monthsEndingDecember(2), { bank_history_start: "2026-03-08" }) } });
    await loaded();
    expect(screen.getByTestId("cash-basis-note")).toHaveTextContent(CASH_BASIS_MESSAGES.fromBankHistory("Mar 8, 2026"));
  });

  it("draws one pair of bars per month with the months in words for a screen reader", async () => {
    startMoneyViewsServer();
    await loaded();
    const chart = screen.getByTestId("cash-flow-chart");
    expect(within(chart).getByLabelText(MESSAGES.chartSummary(MESSAGES.rangeSpoken["6m"], "July 2026", "December 2026"))).toBeTruthy();
    expect(within(screen.getByTestId("cash-flow-chart-label-row").parent ?? chart).getByLabelText(/^December 2026\. Money in \$/, { includeHiddenElements: true })).toBeTruthy();
  });

  it("shows a page of months and then asks for more", async () => {
    startMoneyViewsServer();
    await loaded();
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.rangeSpoken["12m"] }));
    await screen.findByTestId("cash-flow-body");
    expect(within(screen.getByTestId("cash-flow-months")).getAllByTestId("cash-flow-month")).toHaveLength(CASH_FLOW_MONTHS_PAGE);
    expect(screen.queryByRole("button", { name: CASH_FLOW_LOAD_MORE_MESSAGES.loadMore })).toBeNull();
  });

  it("offers no account picker when there are no accounts", async () => {
    startMoneyViewsServer();
    await loaded();
    expect(screen.queryByRole("button", { name: new RegExp(MSG.accountLabel) })).toBeNull();
  });

  it("says when the accounts failed to load, and shows the picker once a retry works", async () => {
    const server = startMoneyViewsServer({ accounts: [anAccount({ id: "a1", name: "Test Account 1", mask: "1234" })] });
    server.failAccountsWith = 500;
    await loaded();
    await screen.findByText(MESSAGES.accountsFailed);
    server.failAccountsWith = null;
    await fireEvent.press(screen.getByRole("button", { name: MONEY_VIEWS_MESSAGES.tryAgain }));
    expect(await screen.findByRole("button", { name: new RegExp(MSG.accountLabel) })).toBeTruthy();
  });

  describe("at the largest text size on the narrowest screen", () => {
    it("keeps every amount on one line down to a floor that fits the longest supported amount in its row", async () => {
      setFontScale(FIT_MONEY_LARGEST_TEXT_SCALE);
      startMoneyViewsServer({ cashFlow: { "6m": aCashFlow([aCashFlowMonth("2026-12", 0, 99_999_999_999_999)]) } });
      await loaded();
      const total = screen.getByTestId("cash-flow-total-net-amount");
      expect(total).toHaveTextContent(FIT_MONEY_WORST_CASE);
      expect(total.props.adjustsFontSizeToFit).toBe(true);
      expect(total.props.numberOfLines).toBe(1);
      expect(total.props.minimumFontScale).toBe(FIT_MONEY_MIN_FONT_SCALE);
      expect(StyleSheet.flatten(total.props.style)).toMatchObject({ flexShrink: 1, minWidth: 0 });
      // screen padding + card padding + card border on each side, then the widest the longest amount can be at the floor.
      const room = FIT_MONEY_NARROWEST_SCREEN_WIDTH - 2 * spacing.lg - 2 * spacing.lg - 2;
      const widestAtFloor = FIT_MONEY_WORST_CASE.length * FIT_MONEY_GLYPH_WIDTH_EM * fontSize.lg * FIT_MONEY_LARGEST_TEXT_SCALE * FIT_MONEY_MIN_FONT_SCALE;
      expect(widestAtFloor).toBeLessThan(room);
    });

    it("lets each row's amount drop under its name instead of squeezing the name", async () => {
      setFontScale(FIT_MONEY_LARGEST_TEXT_SCALE);
      startMoneyViewsServer();
      await loaded();
      for (const id of ["cash-flow-total-in", "cash-flow-total-net", "cash-flow-month-2026-12-out"]) {
        expect(StyleSheet.flatten(screen.getByTestId(id).props.style).flexWrap).toBe("wrap");
      }
    });
  });
});
