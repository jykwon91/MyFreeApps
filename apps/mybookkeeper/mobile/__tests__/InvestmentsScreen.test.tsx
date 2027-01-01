import { HOLDINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/holdingsMessages";
import api from "@platform/core/lib/api";
import { SHOWING_LAST_LOADED_MESSAGE, ToastProvider } from "@platform/mobile";
import { setFontScale } from "@platform/mobile/test-support/fontScale";
import { SHOWN } from "@platform/mobile/test-support/shown";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { AccessibilityInfo, StyleSheet, type ViewStyle } from "react-native";
import { Provider } from "react-redux";
import { FIT_MONEY_LARGEST_TEXT_SCALE, FIT_MONEY_MIN_FONT_SCALE } from "../src/constants/fitMoney";
import { INVESTMENTS_ROUTES, INVESTMENTS_SCREEN_MESSAGES as MESSAGES } from "../src/constants/investments";
import { MONEY_VIEWS_MESSAGES } from "../src/constants/moneyViews";
import InvestmentsScreen from "../src/features/investments/InvestmentsScreen";
import { store } from "../src/lib/store";
import { aHolding, aHoldingList, startInvestmentsServer, TEST_ACCOUNT_1, TEST_ACCOUNT_2 } from "../test-support/investmentsServer";
import { labelStartingWith } from "../test-support/labelStartingWith";
import { textContaining } from "../test-support/textContaining";
import { resetSignedInStore } from "../test-support/renderScreen";
import { MIN_TOUCH_TARGET } from "@platform/mobile";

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

/** Test Account 2's one holding, with a value, so a total that is its sum is not a total of nothing. */
const VALUED_A2 = aHolding(4, { financial_account_id: "a2", account_name: "Test Account 2", value_cents: 77_700 });

async function open() {
  await render(
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>
        <InvestmentsScreen />
      </ToastProvider>
    </Provider>,
  );
}

async function loaded() {
  await open();
  await screen.findByTestId("investments-body");
}

function shown(testID: string): string {
  return String(screen.getByTestId(testID, SHOWN).props.children);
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

/** Every piece of text on screen, joined: for what must appear nowhere. */
function allText(): string {
  const found: string[] = [];
  const walk = (node: unknown): void => {
    if (typeof node === "string") found.push(node);
    if (node === null || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(walk);
    walk((node as { children?: unknown }).children);
  };
  walk(screen.toJSON());
  return found.join(" ");
}

const refresh = () => act(async () => screen.getByTestId("investments-screen").props.refreshControl.props.onRefresh());

describe("the investments screen", () => {
  it("opens on every account and shows the totals as the server worked them out", async () => {
    const server = startInvestmentsServer();
    await loaded();
    expect(server.scopes).toEqual(["all"]);
    expect(shown("investments-total-value-amount")).toBe("$3,075.00");
    expect(shown("investments-total-cost-basis-amount")).toBe("$2,600.00");
    expect(shown("investments-total-gain-loss-amount")).toBe("$425.00");
    expect(screen.getByTestId("investments-total-gain-loss")).toHaveProp("accessibilityLabel", `${MSG.totalGainLoss}, 425 dollars. A gain of 16.3 percent`);
    expect(within(screen.getByTestId("investments-total-gain-loss")).getByText("A gain of 16.3%", SHOWN)).toBeTruthy();
    expect(screen.getByText(MSG.gainLossCoverage)).toBeTruthy();
  });

  it("shows each holding's value, shares, price and its date, cost basis and gain in words, and reads them out", async () => {
    startInvestmentsServer();
    await loaded();
    const row = screen.getByTestId("holding-h1");
    expect(shown("holding-h1-row-amount")).toBe("$2,625.00");
    expect(within(row).getByText(["Test Holding 1 · Test Account 1", "10.5 shares at $250.00 · Price from Dec 18, 2026", "Cost basis $2,100.00 · A gain of $525.00 (25.0%)"].join("\n"), SHOWN)).toBeTruthy();
    expect(row).toHaveProp(
      "accessibilityLabel",
      "TEST1, 2,625 dollars. Test Holding 1, Test Account 1. 10.5 shares at 250 dollars, Price from Dec 18, 2026. Cost basis 2,100 dollars, A gain of 525 dollars (25.0 percent)",
    );
  });

  it("says a holding lost money in words and a minus in speech, not only in a colour", async () => {
    startInvestmentsServer();
    await loaded();
    const row = screen.getByTestId("holding-h2");
    expect(within(row).getByText(textContaining("A loss of $100.00 (20.0%)"), SHOWN)).toBeTruthy();
    expect(row.props.accessibilityLabel).toContain("A loss of 100 dollars (20.0 percent)");
    expect(row.props.accessibilityLabel).not.toContain("-");
  });

  it("names a holding with no ticker by its name, flags an old price, and says the cost basis isn't entered rather than showing a gain", async () => {
    startInvestmentsServer();
    await loaded();
    const row = screen.getByTestId("holding-h3");
    expect(within(row).getByText("Test Holding 3", SHOWN)).toBeTruthy();
    expect(within(row).getByText(textContaining("Old price from Nov 1, 2026"), SHOWN)).toBeTruthy();
    expect(within(row).getByText(textContaining(MESSAGES.costBasisMissing), SHOWN)).toBeTruthy();
    expect(within(row).queryByText(textContaining("A gain"), SHOWN)).toBeNull();
    expect(screen.getByTestId("investments-stale-note")).toHaveTextContent(MSG.staleHint);
  });

  it("shows no old-price note when every price is fresh", async () => {
    const list = aHoldingList();
    startInvestmentsServer({ all: { ...list, holdings: list.holdings.map((holding) => ({ ...holding, is_price_stale: false })) } });
    await loaded();
    expect(screen.queryByTestId("investments-stale-note")).toBeNull();
  });

  it("says a synced holding's missing value, shares and price in words, never as zero, and offers nothing to open", async () => {
    startInvestmentsServer();
    await loaded();
    const row = screen.getByTestId("holding-h4");
    expect(within(row).getByText(MESSAGES.valueNotAvailable, SHOWN)).toBeTruthy();
    expect(within(row).getByText(textContaining(`${MESSAGES.sharesNotAvailable} · ${MESSAGES.priceNotAvailable}`), SHOWN)).toBeTruthy();
    expect(within(row).getByText(textContaining(MSG.syncedFromBank), SHOWN)).toBeTruthy();
    expect(within(row).queryByText(/\$0\.00/, SHOWN)).toBeNull();
    expect(row.props.accessibilityRole).toBeUndefined();
    expect(row.props.accessibilityHint).toBeUndefined();
    expect(within(row).queryByText(MSG.edit, SHOWN)).toBeNull();
  });

  it("shows a price that is missing on its own as not available, with the shares still shown", async () => {
    const list = aHoldingList();
    startInvestmentsServer({ all: { ...list, holdings: [aHolding(5, { quantity: "3.0000000000", price: null, price_as_of: null, value_cents: 3_000 })], allocation: [] } });
    await loaded();
    expect(within(screen.getByTestId("holding-h5")).getByText(textContaining(`3 shares · ${MESSAGES.priceNotAvailable}`), SHOWN)).toBeTruthy();
  });

  it("lists every type's value and its share in words, with bars a screen reader skips", async () => {
    startInvestmentsServer();
    await loaded();
    const etf = screen.getByTestId("investments-allocation-etf");
    expect(shown("investments-allocation-etf-amount")).toBe("$2,625.00");
    expect(within(etf).getByText(MESSAGES.ofValueShown("85.4%"), SHOWN)).toBeTruthy();
    expect(etf).toHaveProp("accessibilityLabel", `ETF, 2,625 dollars. ${MESSAGES.ofValueShown("85.4 percent")}`);
    const bars = screen.getAllByTestId(/^investments-allocation-.*-bar$/, SHOWN);
    expect(bars).toHaveLength(3);
    for (const bar of bars) expect(bar.props.accessibilityElementsHidden).toBe(true);
    expect(screen.queryAllByRole("progressbar")).toHaveLength(0);
    const fill = (type: string): ViewStyle => {
      const [filled] = within(screen.getByTestId(`investments-allocation-${type}-bar`, SHOWN)).getByRole("progressbar", SHOWN).children;
      if (typeof filled === "string") throw new Error("the bar's fill is a view");
      return StyleSheet.flatten(filled.props.style) ?? {};
    };
    expect(parseFloat(String(fill("etf").width))).toBeCloseTo(85.37);
    expect(parseFloat(String(fill("mutual_fund").width))).toBeCloseTo(1.63);
  });

  it("says a type's share isn't available, with no bar, when the server has none", async () => {
    startInvestmentsServer({ all: aHoldingList({ allocation: [{ security_type: "etf", value_cents: -5_000, percent: null }] }) });
    await loaded();
    expect(within(screen.getByTestId("investments-allocation-etf")).getByText(MESSAGES.shareNotAvailable, SHOWN)).toBeTruthy();
    expect(screen.queryByTestId("investments-allocation-etf-bar", SHOWN)).toBeNull();
    expect(screen.getByTestId("investments-allocation-etf")).toHaveProp("accessibilityLabel", `ETF, minus 50 dollars. ${MESSAGES.shareNotAvailable}`);
  });

  it("says in words what the totals can't tell without a cost basis, and never shows NaN or Infinity", async () => {
    startInvestmentsServer({ all: aHoldingList({ totals: { value_cents: 307_500, known_value_cents: 307_500, unpriced_count: 0, cost_basis_cents: null, gain_loss_cents: null, gain_loss_percent: null } }) });
    await loaded();
    expect(within(screen.getByTestId("investments-total-cost-basis")).getByText(MESSAGES.notEntered, SHOWN)).toBeTruthy();
    expect(within(screen.getByTestId("investments-total-gain-loss")).getByText(MESSAGES.gainLossNotAvailable, SHOWN)).toBeTruthy();
    expect(screen.queryByTestId("investments-total-gain-loss-amount", SHOWN)).toBeNull();
    expect(allText()).not.toMatch(/NaN|Infinity/);
  });

  it("doesn't say a cost basis is needed beside a cost basis it shows, when only some holdings have one", async () => {
    startInvestmentsServer({ all: aHoldingList({ totals: { value_cents: 307_500, known_value_cents: 307_500, unpriced_count: 0, cost_basis_cents: 5_000, gain_loss_cents: null, gain_loss_percent: null } }) });
    await loaded();
    expect(shown("investments-total-cost-basis-amount")).toBe("$50.00");
    expect(within(screen.getByTestId("investments-total-gain-loss")).getByText(MESSAGES.gainLossNotAvailable, SHOWN)).toBeTruthy();
    expect(allText()).not.toMatch(/Needs a cost basis/);
  });

  it("says holdings without a value aren't counted when only some have one, and not when all do", async () => {
    startInvestmentsServer({ all: aHoldingList() });
    await loaded();
    expect(within(screen.getByTestId("investments-totals")).getByText(MSG.valueMissingCoverage(1), SHOWN)).toBeTruthy();
    expect(shown("investments-total-value-amount")).toBe("$3,075.00");
  });

  it("leaves out the coverage line when every holding has a value", async () => {
    startInvestmentsServer({ all: aHoldingList({ holdings: aHoldingList().holdings.slice(0, 3), totals: { ...aHoldingList().totals, unpriced_count: 0 } }) });
    await loaded();
    expect(screen.queryByText(MSG.valueMissingCoverage(1), SHOWN)).toBeNull();
  });

  it("shows $0.00 with no 'Not available' and no coverage line for a holding that is genuinely worth nothing", async () => {
    const worthless = aHolding(1, { value_cents: 0, cost_basis_cents: null, gain_loss_cents: null, gain_loss_percent: null });
    startInvestmentsServer({
      all: aHoldingList({
        holdings: [worthless],
        totals: { value_cents: 0, known_value_cents: 0, unpriced_count: 0, cost_basis_cents: null, gain_loss_cents: null, gain_loss_percent: null },
      }),
    });
    await loaded();
    expect(shown("investments-total-value-amount")).toBe("$0.00");
    expect(within(screen.getByTestId("investments-total-value")).queryByText(MSG.totalValueNotAvailable, SHOWN)).toBeNull();
    expect(screen.queryByText(MSG.valueMissingCoverage(1), SHOWN)).toBeNull();
  });

  it("says the value isn't available, with no total of zero and no empty By type card, when no holding has a value", async () => {
    const unknown = (n: number) => aHolding(n, { value_cents: null, cost_basis_cents: null, gain_loss_cents: null, gain_loss_percent: null });
    startInvestmentsServer({
      all: aHoldingList({
        holdings: [unknown(1), unknown(2)],
        allocation: [],
        totals: { value_cents: 0, known_value_cents: null, unpriced_count: 2, cost_basis_cents: null, gain_loss_cents: null, gain_loss_percent: null },
      }),
    });
    await loaded();
    const total = screen.getByTestId("investments-total-value");
    expect(within(total).getByText(MSG.totalValueNotAvailable, SHOWN)).toBeTruthy();
    expect(screen.queryByTestId("investments-total-value-amount", SHOWN)).toBeNull();
    expect(screen.queryByTestId("investments-allocation", SHOWN)).toBeNull();
    expect(allText()).not.toMatch(/\$0\.00/);
  });

  it("states a gain with no percent (a zero cost basis) in words without a percent or a NaN", async () => {
    const list = aHoldingList();
    startInvestmentsServer({
      all: {
        ...list,
        holdings: [aHolding(5, { quantity: "1.0000000000", price: "50.00000000", value_cents: 5_000, cost_basis_cents: 0, gain_loss_cents: 5_000, gain_loss_percent: null })],
        totals: { value_cents: 5_000, known_value_cents: 5_000, unpriced_count: 0, cost_basis_cents: 0, gain_loss_cents: 5_000, gain_loss_percent: null },
        allocation: [{ security_type: "equity", value_cents: 5_000, percent: 100 }],
      },
    });
    await loaded();
    expect(within(screen.getByTestId("holding-h5")).getByText(textContaining("A gain of $50.00"), SHOWN)).toBeTruthy();
    expect(within(screen.getByTestId("investments-total-gain-loss")).getByText("A gain", SHOWN)).toBeTruthy();
    expect(allText()).not.toMatch(/NaN|Infinity|%\)/);
  });

  it("says no gain or loss for exactly zero, and reads a negative total value as a minus in words", async () => {
    startInvestmentsServer({ all: aHoldingList({ totals: { value_cents: -25_000, known_value_cents: -25_000, unpriced_count: 0, cost_basis_cents: 25_000, gain_loss_cents: 0, gain_loss_percent: 0 } }) });
    await loaded();
    expect(screen.getByTestId("investments-total-value")).toHaveProp("accessibilityLabel", `${MSG.totalValue}, minus 250 dollars`);
    expect(shown("investments-total-value-amount")).toBe("-$250.00");
    expect(within(screen.getByTestId("investments-total-gain-loss")).getByText(MESSAGES.noGainOrLoss, SHOWN)).toBeTruthy();
  });

  it("keeps every amount shrinking on one line at the largest text size, however big", async () => {
    setFontScale(FIT_MONEY_LARGEST_TEXT_SCALE);
    startInvestmentsServer({ all: aHoldingList({ totals: { value_cents: 99_999_999_999_999, known_value_cents: 99_999_999_999_999, unpriced_count: 0, cost_basis_cents: 1, gain_loss_cents: 99_999_999_999_998, gain_loss_percent: 9_999_999_999.99 } }) });
    await loaded();
    for (const id of ["investments-total-value-amount", "investments-total-gain-loss-amount", "holding-h1-row-amount"]) {
      expect(StyleSheet.flatten(screen.getAllByTestId(id, SHOWN)[0].props.style)).toMatchObject({ flexShrink: 1, minWidth: 0 });
    }
    expect(screen.getByTestId("investments-total-value-amount").props.adjustsFontSizeToFit).toBe(true);
    expect(screen.getByTestId("investments-total-value-amount").props.minimumFontScale).toBe(FIT_MONEY_MIN_FONT_SCALE);
    expect(StyleSheet.flatten(screen.getByTestId("investments-total-value").props.style).flexWrap).toBe("wrap");
  });

  it("gives the headings their role and a hand-kept holding a touch target of the shared minimum", async () => {
    startInvestmentsServer();
    await loaded();
    expect(within(screen.getByTestId("investments-totals")).getByRole("header")).toHaveTextContent(MESSAGES.totalsTitle);
    expect(within(screen.getByTestId("investments-allocation")).getByRole("header")).toHaveTextContent(MSG.allocationTitle);
    expect(within(screen.getByTestId("investments-holdings")).getAllByRole("header")[0]).toHaveTextContent(MSG.holdingsTitle);
    expect(StyleSheet.flatten(screen.getByTestId("holding-h1").props.style).minHeight).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
    expect(screen.getByRole("button", { name: MSG.add }).props.accessibilityState?.disabled).toBeFalsy();
  });

  it("gives a hand-kept holding to a screen reader once, as the button's own label, with the parts inside hidden", async () => {
    startInvestmentsServer();
    await loaded();
    const row = screen.getByTestId("holding-h1");
    expect(row).toHaveProp("accessibilityRole", "button");
    expect(row).toHaveProp("accessibilityHint", MESSAGES.editHint);
    expect(within(row).queryByTestId("holding-h1-row")).toBeNull();
    expect(within(row).getByTestId("holding-h1-row", SHOWN)).toBeTruthy();
  });

  it("lists the totals, the types, then the holdings, largest first as the server orders them", async () => {
    startInvestmentsServer();
    await loaded();
    expect(testIdsInOrder().filter((id) => /^(investments-(totals|stale-note|allocation|holdings)|holding-h\d)$/.test(id))).toEqual([
      "investments-totals", "investments-stale-note", "investments-allocation", "investments-holdings", "holding-h1", "holding-h2", "holding-h3", "holding-h4",
    ]);
  });

  it("shows a skeleton with the loaded body's cards and rows while it loads, and the same card shape", async () => {
    const server = startInvestmentsServer();
    server.hold("all");
    await open();
    await screen.findByTestId("investments-skeleton");
    const skeleton = {
      cards: testIdsInOrder().filter((id) => /^investments-skeleton-(totals|allocation|holdings)$/.test(id)).map((id) => id.replace("investments-skeleton-", "")),
      totalRows: screen.getAllByTestId("investments-skeleton-total-row").length,
      allocationRows: screen.getAllByTestId("investments-skeleton-allocation-row").length,
      holdingRows: screen.getAllByTestId("investments-skeleton-holding-row").length,
    };
    const cardStyle = (id: string) => {
      const { gap, padding, borderWidth } = StyleSheet.flatten(screen.getByTestId(id).props.style);
      return { gap, padding, borderWidth };
    };
    const skeletonCards = { totals: cardStyle("investments-skeleton-totals"), allocation: cardStyle("investments-skeleton-allocation"), holdings: cardStyle("investments-skeleton-holdings") };
    await act(async () => server.release("all"));
    await screen.findByTestId("investments-body");
    const body = {
      cards: testIdsInOrder().filter((id) => ["investments-totals", "investments-allocation", "investments-holdings"].includes(id)).map((id) => id.replace("investments-", "")),
      totalRows: screen.getAllByTestId(/^investments-total-(value|cost-basis|gain-loss)$/).length,
      allocationRows: screen.getAllByTestId(/^investments-allocation-(etf|equity|mutual_fund)$/).length,
      holdingRows: screen.getAllByTestId(/^holding-h\d$/).length,
    };
    expect(skeleton.cards).toEqual(["totals", "allocation", "holdings"]);
    expect(skeleton).toEqual(body);
    expect({ totals: cardStyle("investments-totals"), allocation: cardStyle("investments-allocation"), holdings: cardStyle("investments-holdings") }).toEqual(skeletonCards);
  });

  it("says so, and retries, when the holdings can't load", async () => {
    const server = startInvestmentsServer();
    server.failWith = 500;
    await open();
    await screen.findByText(MESSAGES.loadFailedHeading);
    expect(screen.queryByTestId("investments-skeleton")).toBeNull();
    server.failWith = null;
    await fireEvent.press(screen.getByRole("button", { name: MONEY_VIEWS_MESSAGES.tryAgain }));
    await screen.findByTestId("investments-body");
    expect(screen.queryByText(MESSAGES.loadFailedHeading)).toBeNull();
  });

  it("says so, and retries, when the accounts can't load, and asks for no holdings meanwhile", async () => {
    const server = startInvestmentsServer();
    server.failAccountsWith = 500;
    await open();
    await screen.findByText(MESSAGES.loadFailedHeading);
    expect(server.scopes).toEqual([]);
    server.failAccountsWith = null;
    await fireEvent.press(screen.getByRole("button", { name: MONEY_VIEWS_MESSAGES.tryAgain }));
    await screen.findByTestId("investments-body");
  });

  it("refreshes on pull and keeps what it has, with a note, when the refresh fails", async () => {
    const server = startInvestmentsServer();
    await loaded();
    server.failWith = 500;
    await refresh();
    expect(server.scopes).toEqual(["all", "all"]);
    expect(shown("investments-total-value-amount")).toBe("$3,075.00");
    expect(screen.getByText(SHOWING_LAST_LOADED_MESSAGE)).toBeTruthy();
  });

  it("says there are no investment accounts, with a way to the accounts inside the app, and asks for no holdings", async () => {
    const server = startInvestmentsServer({}, [TEST_ACCOUNT_1].map((account) => ({ ...account, account_type: "checking" as const })));
    await open();
    await screen.findByText(MESSAGES.noAccountsHeading);
    expect(screen.getByText(MESSAGES.noAccountsBody)).toBeTruthy();
    expect(server.scopes).toEqual([]);
    await fireEvent.press(screen.getByRole("button", { name: MSG.noAccountsAction }));
    expect(router.push).toHaveBeenCalledWith(INVESTMENTS_ROUTES.financialAccounts);
    expect(INVESTMENTS_ROUTES.financialAccounts).toBe("/financial-accounts");
  });

  it("leaves a closed investment account out, so a person with only closed ones sees there are none", async () => {
    startInvestmentsServer({}, [{ ...TEST_ACCOUNT_1, closed_on: "2026-01-01" }]);
    await open();
    await screen.findByText(MESSAGES.noAccountsHeading);
  });

  describe("an account with no holdings", () => {
    const EMPTY = aHoldingList({ holdings: [], allocation: [], totals: { value_cents: 0, known_value_cents: 0, unpriced_count: 0, cost_basis_cents: null, gain_loss_cents: null, gain_loss_percent: null } });

    it("invites an owner to add the first one when the account is kept by hand, and opens the form", async () => {
      startInvestmentsServer({ all: EMPTY }, [TEST_ACCOUNT_1]);
      await open();
      await screen.findByText(MSG.noHoldingsManual);
      await fireEvent.press(screen.getByRole("button", { name: MSG.addFirst }));
      await screen.findByText(MSG.addTitle);
    });

    it("says they arrive with the next sync when every account is synced from a bank, with nothing to add", async () => {
      startInvestmentsServer({ all: EMPTY }, [TEST_ACCOUNT_2]);
      await open();
      await screen.findByText(MSG.noHoldingsSynced);
      expect(screen.queryByRole("button", { name: MSG.addFirst })).toBeNull();
      expect(screen.queryByRole("button", { name: MSG.add })).toBeNull();
    });

    it("tells neither the viewer's words nor the owner's instruction while the role is unknown, then an owner's", async () => {
      const server = startInvestmentsServer({ all: EMPTY }, [TEST_ACCOUNT_1]);
      server.holdRole();
      await open();
      await screen.findByText(MSG.noHoldings);
      expect(screen.queryByText(MSG.noHoldingsManual)).toBeNull();
      expect(screen.queryByRole("button", { name: MSG.addFirst })).toBeNull();
      expect(screen.queryByRole("button", { name: MSG.add })).toBeNull();
      await act(async () => server.releaseRole());
      expect(await screen.findByText(MSG.noHoldingsManual)).toBeTruthy();
      expect(screen.getByRole("button", { name: MSG.addFirst })).toBeTruthy();
    });

    it("gives a viewer no instruction they can't follow", async () => {
      const server = startInvestmentsServer({ all: EMPTY }, [TEST_ACCOUNT_1]);
      server.role = "viewer";
      await open();
      await waitFor(() => expect(server.roleAnswers).toBeGreaterThan(0));
      await screen.findByText(MSG.noHoldings);
      expect(screen.queryByText(MSG.noHoldingsManual)).toBeNull();
      expect(screen.queryByRole("button", { name: MSG.addFirst })).toBeNull();
    });
  });

  describe("the account", () => {
    const TWO = [TEST_ACCOUNT_1, TEST_ACCOUNT_2];
    const accountButton = (name: string) => screen.getByRole("button", { name: labelStartingWith(`${MSG.accountLabel}, ${name}`) });
    const pick = async (name: string) => {
      await fireEvent.press(accountButton(MSG.allAccounts));
      await fireEvent.press(await screen.findByRole("radio", { name }));
    };

    it("has no picker with one investment account, and asks for every account's holdings", async () => {
      const server = startInvestmentsServer({}, [TEST_ACCOUNT_1]);
      await loaded();
      expect(screen.queryByRole("button", { name: labelStartingWith(MSG.accountLabel) })).toBeNull();
      expect(server.scopes).toEqual(["all"]);
    });

    it("asks for the account picked, and shows none of the other's figures under its name while it loads", async () => {
      const server = startInvestmentsServer({ a2: aHoldingList({ holdings: [VALUED_A2], totals: { value_cents: 77_700, known_value_cents: 77_700, unpriced_count: 0, cost_basis_cents: null, gain_loss_cents: null, gain_loss_percent: null } }) }, TWO);
      server.hold("a2");
      await loaded();
      await pick("Test Account 2 ··1234");
      await screen.findByTestId("investments-skeleton");
      expect(server.scopes).toEqual(["all", "a2"]);
      expect(screen.queryByTestId("investments-body")).toBeNull();
      expect(screen.queryByTestId("investments-total-value-amount", SHOWN)).toBeNull();
      expect(accountButton("Test Account 2")).toBeTruthy();
      await act(async () => server.release("a2"));
      await screen.findByTestId("investments-body");
      expect(shown("investments-total-value-amount")).toBe("$777.00");
    });

    it("names the account the answer on screen was asked for, and shows the answer for it after a quick back and forth", async () => {
      const server = startInvestmentsServer({ a2: aHoldingList({ holdings: [VALUED_A2], totals: { value_cents: 77_700, known_value_cents: 77_700, unpriced_count: 0, cost_basis_cents: null, gain_loss_cents: null, gain_loss_percent: null } }) }, TWO);
      await loaded();
      server.hold("a2");
      await pick("Test Account 2 ··1234");
      await screen.findByTestId("investments-skeleton");
      await fireEvent.press(accountButton("Test Account 2"));
      await fireEvent.press(await screen.findByRole("radio", { name: MSG.allAccounts }));
      await act(async () => server.release("a2"));
      await screen.findByTestId("investments-body");
      expect(shown("investments-total-value-amount")).toBe("$3,075.00");
      expect(accountButton(MSG.allAccounts)).toBeTruthy();
    });

    it("falls back to every account, and shows its figures, when the picked account is no longer an investment account", async () => {
      const server = startInvestmentsServer({ a2: aHoldingList({ holdings: [VALUED_A2], totals: { value_cents: 77_700, known_value_cents: 77_700, unpriced_count: 0, cost_basis_cents: null, gain_loss_cents: null, gain_loss_percent: null } }) }, TWO);
      await loaded();
      await pick("Test Account 2 ··1234");
      await waitFor(() => expect(shown("investments-total-value-amount")).toBe("$777.00"));
      server.accounts = [TEST_ACCOUNT_1, { ...TEST_ACCOUNT_2, account_type: "checking" }];
      await refresh();
      await waitFor(() => expect(screen.queryByRole("button", { name: labelStartingWith(MSG.accountLabel) })).toBeNull());
      expect(shown("investments-total-value-amount")).toBe("$3,075.00");
    });

    it("shows the failure panel, not the last account's figures or the stale note, when the account picked fails to load", async () => {
      const server = startInvestmentsServer({}, TWO);
      await loaded();
      server.failWith = 500;
      await pick("Test Account 2 ··1234");
      await screen.findByText(MESSAGES.loadFailedHeading);
      expect(screen.queryByTestId("investments-body")).toBeNull();
      expect(screen.queryByTestId("investments-total-value-amount", SHOWN)).toBeNull();
      expect(screen.queryByText(SHOWING_LAST_LOADED_MESSAGE)).toBeNull();
    });

    it("says nothing when it opens, then once per change what the account now holds, or that it couldn't load", async () => {
      const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
      const empty = aHoldingList({ holdings: [], allocation: [], totals: { value_cents: 0, known_value_cents: 0, unpriced_count: 0, cost_basis_cents: null, gain_loss_cents: null, gain_loss_percent: null } });
      const server = startInvestmentsServer({ a2: empty }, TWO);
      await loaded();
      expect(announce).not.toHaveBeenCalled();
      await pick("Test Account 2 ··1234");
      await screen.findByText(MSG.noHoldingsSynced);
      expect(announce.mock.calls).toEqual([[MESSAGES.announceNoHoldings("Test Account 2 ··1234")]]);
      await fireEvent.press(accountButton("Test Account 2"));
      await fireEvent.press(await screen.findByRole("radio", { name: MSG.allAccounts }));
      await screen.findByTestId("investments-body");
      expect(announce).toHaveBeenLastCalledWith(`${MSG.allAccounts}, value 3,075 dollars, ${MESSAGES.announceValuePartial}, up 425 dollars`);
      server.failWith = 500;
      await fireEvent.press(accountButton(MSG.allAccounts));
      await fireEvent.press(await screen.findByRole("radio", { name: "Test Account 1" }));
      await screen.findByText(MESSAGES.loadFailedHeading);
      expect(announce).toHaveBeenLastCalledWith(MESSAGES.announceCouldntLoad("Test Account 1"));
      expect(announce).toHaveBeenCalledTimes(3);
    });

    it("says a loss in words when the totals are down, from the server's own figure", async () => {
      const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
      startInvestmentsServer({ a2: aHoldingList({ holdings: [VALUED_A2], totals: { value_cents: 50_000, known_value_cents: 50_000, unpriced_count: 0, cost_basis_cents: 60_000, gain_loss_cents: -10_000, gain_loss_percent: -16.67 } }) }, TWO);
      await loaded();
      await pick("Test Account 2 ··1234");
      await screen.findByTestId("investments-body");
      expect(announce.mock.calls).toEqual([["Test Account 2 ··1234, value 500 dollars, down 100 dollars"]]);
      expect(within(screen.getByTestId("investments-total-gain-loss")).getByText("A loss of 16.7%", SHOWN)).toBeTruthy();
    });

    it("reads the account out once when it changes, and not again when a refresh changes its figures", async () => {
      const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
      const server = startInvestmentsServer({ a2: aHoldingList({ holdings: [VALUED_A2] }) }, TWO);
      await loaded();
      await pick("Test Account 2 ··1234");
      await screen.findByTestId("investments-body");
      expect(announce).toHaveBeenCalledTimes(1);
      server.answers.a2 = aHoldingList({ holdings: [VALUED_A2], totals: { value_cents: 1_000, known_value_cents: 1_000, unpriced_count: 0, cost_basis_cents: null, gain_loss_cents: null, gain_loss_percent: null } });
      await refresh();
      await waitFor(() => expect(shown("investments-total-value-amount")).toBe("$10.00"));
      expect(announce).toHaveBeenCalledTimes(1);
    });

    it("reads the account again when the person goes to one still loading and straight back", async () => {
      const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
      const server = startInvestmentsServer({}, TWO);
      await loaded();
      await pick("Test Account 2 ··1234");
      await screen.findByTestId("investments-body");
      expect(announce).toHaveBeenCalledTimes(1);
      server.hold("a1");
      await fireEvent.press(accountButton("Test Account 2"));
      await fireEvent.press(await screen.findByRole("radio", { name: "Test Account 1" }));
      await screen.findByTestId("investments-skeleton");
      await fireEvent.press(accountButton("Test Account 1"));
      await fireEvent.press(await screen.findByRole("radio", { name: "Test Account 2 ··1234" }));
      await screen.findByTestId("investments-body");
      expect(announce).toHaveBeenCalledTimes(2);
      expect(announce.mock.calls[1]).toEqual(announce.mock.calls[0]);
      await act(async () => server.release("a1"));
    });

    it("reads the account out when Try again gets it after it failed to load", async () => {
      const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
      const server = startInvestmentsServer({ a2: aHoldingList({ holdings: [VALUED_A2] }) }, TWO);
      await loaded();
      server.failWith = 500;
      await pick("Test Account 2 ··1234");
      await screen.findByText(MESSAGES.loadFailedHeading);
      server.failWith = null;
      await fireEvent.press(screen.getByRole("button", { name: MONEY_VIEWS_MESSAGES.tryAgain }));
      await screen.findByTestId("investments-body");
      expect(announce.mock.calls.map(([words]) => words)).toEqual([MESSAGES.announceCouldntLoad("Test Account 2 ··1234"), expect.stringContaining("Test Account 2 ··1234, value 3,075 dollars")]);
    });
  });

  describe("for a viewer", () => {
    async function openAsViewer(server: ReturnType<typeof startInvestmentsServer>) {
      server.role = "viewer";
      await open();
      await waitFor(() => expect(server.roleAnswers).toBeGreaterThan(0));
      await act(async () => undefined);
    }

    it("reads every holding but offers no way to add, edit or remove one", async () => {
      const server = startInvestmentsServer();
      await openAsViewer(server);
      await screen.findByTestId("investments-body");
      expect(screen.queryByRole("button", { name: MSG.add })).toBeNull();
      expect(screen.queryByText(MSG.edit, SHOWN)).toBeNull();
      const row = screen.getByTestId("holding-h1");
      expect(row.props.accessibilityRole).toBeUndefined();
      expect(row.props.accessibilityHint).toBeUndefined();
      expect(within(row).getByTestId("holding-h1-row")).toHaveProp("accessibilityLabel", expect.stringContaining("2,625 dollars"));
      await fireEvent.press(row);
      expect(screen.queryByText(MSG.editTitle)).toBeNull();
    });

    it("offers the same row to an owner as a button with its action, once the role is known", async () => {
      const server = startInvestmentsServer();
      server.holdRole();
      await open();
      await screen.findByTestId("investments-body");
      expect(screen.queryByText(MSG.edit, SHOWN)).toBeNull();
      expect(screen.queryByRole("button", { name: MSG.add })).toBeNull();
      await act(async () => server.releaseRole());
      expect((await screen.findAllByText(MSG.edit, SHOWN)).length).toBeGreaterThan(0);
      expect(screen.getByTestId("holding-h1")).toHaveProp("accessibilityRole", "button");
      expect(screen.getByRole("button", { name: MSG.add })).toBeTruthy();
    });
  });

  it("offers nothing to open on a synced holding even to an owner, and opens a hand-kept one", async () => {
    startInvestmentsServer();
    await loaded();
    expect(screen.getByTestId("holding-h4").props.accessibilityRole).toBeUndefined();
    await fireEvent.press(screen.getByTestId("holding-h4"));
    expect(screen.queryByText(MSG.editTitle)).toBeNull();
    await fireEvent.press(screen.getByTestId("holding-h2"));
    expect(await screen.findByText(MSG.editTitle)).toBeTruthy();
  });
});
