import { NET_WORTH_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/netWorthMessages";
import { setFontScale } from "@platform/mobile/test-support/fontScale";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { StyleSheet } from "react-native";
import * as localeSeparator from "@platform/core/utils/localeDecimalSeparator";
import { Provider } from "react-redux";
import { fontSize, spacing, ToastProvider } from "@platform/mobile";
import api from "@platform/core/lib/api";
import { FIT_MONEY_GLYPH_WIDTH_EM, FIT_MONEY_LARGEST_TEXT_SCALE, FIT_MONEY_LONG_MAX_LINES, FIT_MONEY_MIN_FONT_SCALE, FIT_MONEY_NARROWEST_SCREEN_WIDTH, FIT_MONEY_WORST_CASE } from "../src/constants/fitMoney";
import { NET_WORTH_AXIS_MAX_FONT_SCALE, NET_WORTH_CARD_BORDER_WIDTH, NET_WORTH_LOAD_MORE_MESSAGES, NET_WORTH_SCREEN_MESSAGES as MESSAGES, NET_WORTH_SKELETON_GROUPS, NET_WORTH_VALUES_PAGE } from "../src/constants/netWorth";
import HomeCard from "../src/features/home/HomeCard";
import { spokenBalance } from "../src/features/money/moneySpeech";
import NetWorthScreen from "../src/features/netWorth/NetWorthScreen";
import { store } from "../src/lib/store";
import { holdAndCountWrites } from "../test-support/holdAndCountWrites";
import { holdReads } from "../test-support/holdReads";
import { aHistory, aLine, aNetWorth, historyPoints, startNetWorthServer } from "../test-support/netWorthServer";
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

async function show() {
  await render(
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>
        <NetWorthScreen />
      </ToastProvider>
    </Provider>,
  );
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

function valueField() {
  return screen.getByLabelText(MSG.valueLabel("Test Property 1"), { exact: false });
}

async function loaded() {
  await show();
  await screen.findByTestId("net-worth-headline");
}

describe("the net worth screen", () => {
  it("leads with the net total, then the history, then the groups", async () => {
    startNetWorthServer();
    await loaded();
    await screen.findByTestId("net-worth-chart");
    const ids = testIdsInOrder();
    expect(ids.indexOf("net-worth-headline")).toBeLessThan(ids.indexOf("net-worth-history"));
    expect(ids.indexOf("net-worth-history")).toBeLessThan(ids.indexOf("net-worth-group-cash"));
    expect(ids.indexOf("net-worth-total")).toBeLessThan(ids.indexOf("net-worth-assets"));
    expect(ids.indexOf("net-worth-assets")).toBeLessThan(ids.indexOf("net-worth-liabilities"));
  });

  it("shows the server's totals and group totals as the website writes them", async () => {
    startNetWorthServer();
    await loaded();
    expect(screen.getByTestId("net-worth-total")).toHaveTextContent("$180,000.00");
    expect(screen.getByTestId("net-worth-assets")).toHaveTextContent("$300,000.00");
    expect(screen.getByTestId("net-worth-liabilities")).toHaveTextContent("$120,000.00");
    expect(screen.getByText(MSG.asOf("Dec 20, 2026"))).toBeTruthy();
    const totals = screen.getAllByTestId("net-worth-group-total").map((node) => node.props.children);
    expect(totals).toEqual(["$10,000.00", "$290,000.00", "$120,000.00"]);
  });

  it("writes a negative net worth with its sign and says it in words to a screen reader", async () => {
    startNetWorthServer(aNetWorth({ assets_cents: 1_000_000, liabilities_cents: 1_050_000, net_cents: -50_000 }));
    await loaded();
    expect(screen.getByTestId("net-worth-total")).toHaveTextContent("-$500.00");
    expect(screen.getByTestId("net-worth-headline").props.accessibilityLabel).toContain("Net worth, minus 500 dollars");
  });

  it("labels the groups and lists each line with its note", async () => {
    startNetWorthServer();
    await loaded();
    expect(screen.getByText("Cash")).toBeTruthy();
    expect(screen.getByText("Property")).toBeTruthy();
    expect(screen.getByText("Loans & mortgages")).toBeTruthy();
    const line = within(screen.getByTestId("net-worth-line-a1"));
    expect(line.getByText("Test Account 1")).toBeTruthy();
    expect(line.getByTestId("net-worth-line-amount")).toHaveTextContent("$10,000.00");
    expect(line.getByTestId("net-worth-line-note")).toHaveTextContent(MSG.asOf("Dec 18, 2026"));
  });

  it("shows an em dash and why for a line with no value, and why for one left out of the total", async () => {
    startNetWorthServer(aNetWorth({
      groups: [{
        key: "property", classification: "asset", total_cents: 0,
        lines: [
          aLine({ source: "property", id: "p1", name: "Test Property 1", amount_cents: null, as_of: null, in_total: false }),
          aLine({ id: "e1", name: "Test Account 2", currency: "EUR", amount_cents: 5_000, in_total: false }),
        ],
      }],
    }));
    await loaded();
    expect(within(screen.getByTestId("net-worth-line-p1")).getByTestId("net-worth-line-amount")).toHaveTextContent("—");
    expect(within(screen.getByTestId("net-worth-line-p1")).getByTestId("net-worth-line-note")).toHaveTextContent(MSG.noValue);
    expect(within(screen.getByTestId("net-worth-line-e1")).getByTestId("net-worth-line-amount")).toHaveTextContent("€50.00");
    expect(within(screen.getByTestId("net-worth-line-e1")).getByTestId("net-worth-line-note")).toHaveTextContent(MSG.otherCurrency("EUR"));
  });

  it("sends an out-of-date loan to its own edit screen, and an out-of-date account nowhere", async () => {
    startNetWorthServer(aNetWorth({
      groups: [
        { key: "cash", classification: "asset", total_cents: 100, lines: [aLine({ is_stale: true })] },
        { key: "loans", classification: "liability", total_cents: 100, lines: [aLine({ source: "mortgage", id: "m1", name: "Test Mortgage 1", is_stale: true })] },
      ],
    }));
    await loaded();
    expect(within(screen.getByTestId("net-worth-line-a1")).queryAllByRole("button")).toHaveLength(0);
    expect(within(screen.getByTestId("net-worth-line-a1")).getByText(MESSAGES.accountBalanceOnWebsite)).toBeTruthy();
    expect(within(screen.getByTestId("net-worth-line-a1")).getByTestId("net-worth-line-note")).toHaveTextContent(MSG.stale("Dec 18, 2026"));
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.updateLoanLabel("Test Mortgage 1") }));
    expect(router.push).toHaveBeenCalledWith("/mortgages/m1/edit");
  });

  it("offers no update on a current loan", async () => {
    startNetWorthServer();
    await loaded();
    expect(screen.queryByRole("button", { name: MESSAGES.updateLoanLabel("Test Mortgage 1") })).toBeNull();
  });

  it("never opens a link to the website", async () => {
    startNetWorthServer();
    await loaded();
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });
});

describe("the history", () => {
  it("asks for the default range first and describes the line in words", async () => {
    const server = startNetWorthServer();
    await loaded();
    await screen.findByTestId("net-worth-chart");
    expect(server.requests).toContain("GET /net-worth/history 3m");
    const label = screen.getByTestId("net-worth-chart").props.accessibilityLabel as string;
    expect(label).toContain(MSG.chartLabel);
    expect(label).toContain(MESSAGES.rangeSpoken["3m"]);
    expect(label).toContain("Dec 16, 2026, 100,000 dollars");
    expect(label).toContain("Dec 20, 2026, 104,000 dollars");
  });

  it("says in words where the range starts and ends and its lowest and highest day", async () => {
    startNetWorthServer(aNetWorth(), { "3m": aHistory("3m", [
      { day: "2026-12-01", net_cents: 500_000, assets_cents: 600_000, liabilities_cents: 100_000 },
      { day: "2026-12-02", net_cents: -200_000, assets_cents: 0, liabilities_cents: 200_000 },
      { day: "2026-12-03", net_cents: 900_000, assets_cents: 900_000, liabilities_cents: 0 },
      { day: "2026-12-04", net_cents: 700_000, assets_cents: 700_000, liabilities_cents: 0 },
    ]) });
    await loaded();
    const values = within(await screen.findByTestId("net-worth-values"));
    expect(values.getByLabelText(`${MESSAGES.start}, Dec 1, 2026, 5,000 dollars`)).toBeTruthy();
    expect(values.getByLabelText(`${MESSAGES.latest}, Dec 4, 2026, 7,000 dollars`)).toBeTruthy();
    expect(values.getByLabelText(`${MESSAGES.lowest}, Dec 2, 2026, minus 2,000 dollars`)).toBeTruthy();
    expect(values.getByLabelText(`${MESSAGES.highest}, Dec 3, 2026, 9,000 dollars`)).toBeTruthy();
  });

  it("lists every day newest first, a page at a time", async () => {
    startNetWorthServer(aNetWorth(), { "3m": aHistory("3m", historyPoints(NET_WORTH_VALUES_PAGE + 5)) });
    await loaded();
    await fireEvent.press(await screen.findByTestId("net-worth-values-toggle"));
    const list = within(screen.getByTestId("net-worth-values-list"));
    expect(list.getAllByText(/^[A-Z][a-z]{2} \d{1,2}, \d{4}$/)).toHaveLength(NET_WORTH_VALUES_PAGE);
    expect(list.getByText("Dec 20, 2026")).toBeTruthy();
    expect(list.getByText(NET_WORTH_LOAD_MORE_MESSAGES.showingCount(NET_WORTH_VALUES_PAGE, NET_WORTH_VALUES_PAGE + 5))).toBeTruthy();
    await fireEvent.press(list.getByRole("button", { name: NET_WORTH_LOAD_MORE_MESSAGES.loadMore }));
    expect(within(screen.getByTestId("net-worth-values-list")).getAllByText(/^[A-Z][a-z]{2} \d{1,2}, \d{4}$/)).toHaveLength(NET_WORTH_VALUES_PAGE + 5);
    expect(screen.queryByRole("button", { name: NET_WORTH_LOAD_MORE_MESSAGES.loadMore })).toBeNull();
  });

  it("labels each day by the date it is, across a clock change and a month end", async () => {
    startNetWorthServer(aNetWorth(), { "3m": aHistory("3m", [
      { day: "2026-03-07", net_cents: 100, assets_cents: 100, liabilities_cents: 0 },
      { day: "2026-03-08", net_cents: 200, assets_cents: 200, liabilities_cents: 0 },
      { day: "2026-03-09", net_cents: 300, assets_cents: 300, liabilities_cents: 0 },
      { day: "2026-11-01", net_cents: 400, assets_cents: 400, liabilities_cents: 0 },
      { day: "2026-12-31", net_cents: 500, assets_cents: 500, liabilities_cents: 0 },
    ]) });
    await loaded();
    await fireEvent.press(await screen.findByTestId("net-worth-values-toggle"));
    const list = within(screen.getByTestId("net-worth-values-list"));
    expect(list.getAllByText(/^[A-Z][a-z]{2} \d{1,2}, \d{4}$/).map((node) => node.props.children)).toEqual([
      "Dec 31, 2026", "Nov 1, 2026", "Mar 9, 2026", "Mar 8, 2026", "Mar 7, 2026",
    ]);
  });

  it("fetches the range that is picked and shows it as picked", async () => {
    const server = startNetWorthServer();
    await loaded();
    await screen.findByTestId("net-worth-chart");
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.rangeSpoken["1y"] }));
    await waitFor(() => expect(server.requests).toContain("GET /net-worth/history 1y"));
    await waitFor(() => expect(screen.getByTestId("net-worth-chart").props.accessibilityLabel).toContain(MESSAGES.rangeSpoken["1y"]));
    expect(screen.getByRole("tab", { name: MESSAGES.rangeSpoken["1y"] }).props.accessibilityState.selected).toBe(true);
  });

  it("never shows one range's line under another range's name while the new one loads", async () => {
    const server = startNetWorthServer();
    await loaded();
    await screen.findByTestId("net-worth-chart");
    server.holdHistory("1y");
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.rangeSpoken["1y"] }));
    await screen.findByTestId("net-worth-chart-skeleton");
    expect(screen.queryByTestId("net-worth-chart")).toBeNull();
    expect(screen.queryByTestId("net-worth-values")).toBeNull();
    await act(async () => server.release("1y"));
    await waitFor(() => expect(screen.getByTestId("net-worth-chart").props.accessibilityLabel).toContain(MESSAGES.rangeSpoken["1y"]));
  });

  it("closes the list of days when the range changes, even back to a range it already has", async () => {
    startNetWorthServer();
    await loaded();
    await fireEvent.press(await screen.findByTestId("net-worth-values-toggle"));
    expect(screen.getByTestId("net-worth-values-list")).toBeTruthy();
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.rangeSpoken["1m"] }));
    await waitFor(() => expect(screen.getByTestId("net-worth-chart").props.accessibilityLabel).toContain(MESSAGES.rangeSpoken["1m"]));
    expect(screen.queryByTestId("net-worth-values-list")).toBeNull();
    await fireEvent.press(screen.getByTestId("net-worth-values-toggle"));
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.rangeSpoken["3m"] }));
    await waitFor(() => expect(screen.getByTestId("net-worth-chart").props.accessibilityLabel).toContain(MESSAGES.rangeSpoken["3m"]));
    expect(screen.queryByTestId("net-worth-values-list")).toBeNull();
  });

  it("says the chart starts today when there is only one day", async () => {
    startNetWorthServer(aNetWorth(), { "3m": aHistory("3m", historyPoints(1)) });
    await loaded();
    expect(await screen.findByTestId("net-worth-history-empty")).toHaveTextContent(MSG.historyEmpty);
    expect(screen.queryByTestId("net-worth-chart")).toBeNull();
  });

  it("keeps the totals and says the history failed, then tries again on request", async () => {
    const server = startNetWorthServer();
    server.failHistoryWith = 500;
    await loaded();
    await screen.findByText(MSG.historyLoadFailed);
    expect(screen.getByTestId("net-worth-total")).toHaveTextContent("$180,000.00");
    server.failHistoryWith = null;
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.tryAgain }));
    await screen.findByTestId("net-worth-chart");
    expect(screen.queryByText(MSG.historyLoadFailed)).toBeNull();
  });
});

describe("states", () => {
  it("shows a skeleton shaped like the loaded screen", async () => {
    startNetWorthServer();
    holdReads();
    await show();
    await screen.findByTestId("net-worth-skeleton");
    expect(screen.getByTestId("net-worth-skeleton-headline")).toBeTruthy();
    expect(screen.getByTestId("net-worth-skeleton-history")).toBeTruthy();
    expect(screen.getAllByTestId("net-worth-skeleton-group")).toHaveLength(NET_WORTH_SKELETON_GROUPS.length);
    expect(screen.getAllByTestId("net-worth-skeleton-row")).toHaveLength(NET_WORTH_SKELETON_GROUPS.flat().length);
  });

  it("draws the history card's skeleton with the same border, padding and gap as the HomeCard it stands in for", async () => {
    startNetWorthServer();
    holdReads();
    await show();
    await screen.findByTestId("net-worth-skeleton");
    const outline = (id: string) => {
      const { gap, padding, borderWidth } = StyleSheet.flatten(screen.getByTestId(id).props.style);
      return { gap, padding, borderWidth };
    };
    const skeleton = outline("net-worth-skeleton-history");
    await render(<HomeCard testID="reference-card" title="Reference">{null}</HomeCard>);
    expect(skeleton).toEqual(outline("reference-card"));
  });

  it("explains an empty net worth in the app's own words, with a way to add a mortgage", async () => {
    startNetWorthServer(aNetWorth({ groups: [], assets_cents: 0, liabilities_cents: 0, net_cents: 0 }));
    await show();
    await screen.findByText(MESSAGES.emptyHeading);
    expect(await screen.findByText(MESSAGES.emptyBody)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.emptyAction }));
    expect(router.push).toHaveBeenCalledWith("/mortgages/new");
  });

  it("doesn't tell a viewer to connect a bank, which they can't", async () => {
    const server = startNetWorthServer(aNetWorth({ groups: [], assets_cents: 0, liabilities_cents: 0, net_cents: 0 }));
    server.role = "viewer";
    await show();
    await screen.findByText(MESSAGES.emptyHeading);
    expect(await screen.findByText(MESSAGES.emptyBodyViewer)).toBeTruthy();
    expect(screen.queryByText(MESSAGES.emptyBody)).toBeNull();
    expect(screen.queryByRole("button", { name: MESSAGES.emptyAction })).toBeNull();
  });

  it("gives no instruction and no button until the role is known, then an owner's", async () => {
    const server = startNetWorthServer(aNetWorth({ groups: [], assets_cents: 0, liabilities_cents: 0, net_cents: 0 }));
    server.holdRole();
    await show();
    await screen.findByText(MESSAGES.emptyHeading);
    expect(screen.getByText(MESSAGES.emptyWhileRoleLoads)).toBeTruthy();
    expect(screen.queryByText(MESSAGES.emptyBody)).toBeNull();
    expect(screen.queryByText(MESSAGES.emptyBodyViewer)).toBeNull();
    expect(screen.queryByRole("button", { name: MESSAGES.emptyAction })).toBeNull();
    await act(async () => server.releaseRole());
    expect(await screen.findByText(MESSAGES.emptyBody)).toBeTruthy();
    expect(screen.getByRole("button", { name: MESSAGES.emptyAction })).toBeTruthy();
  });

  it("says it couldn't load and tries again on request", async () => {
    const server = startNetWorthServer();
    server.failNetWorthWith = 500;
    await show();
    await screen.findByText(MESSAGES.loadFailedHeading);
    server.failNetWorthWith = null;
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.tryAgain }));
    await screen.findByTestId("net-worth-headline");
    expect(screen.queryByText(MESSAGES.loadFailedHeading)).toBeNull();
  });

  it("refreshes the totals and the history together on pull", async () => {
    const server = startNetWorthServer();
    await loaded();
    await screen.findByTestId("net-worth-chart");
    server.requests.length = 0;
    await act(async () => {
      await screen.getByTestId("net-worth-screen").props.refreshControl.props.onRefresh();
    });
    expect(server.requests).toEqual(expect.arrayContaining(["GET /net-worth", "GET /net-worth/history 3m"]));
  });

  it("keeps showing what it has when a refresh fails", async () => {
    const server = startNetWorthServer();
    await loaded();
    server.failNetWorthWith = 500;
    await act(async () => {
      await screen.getByTestId("net-worth-screen").props.refreshControl.props.onRefresh();
    });
    expect(screen.getByTestId("net-worth-total")).toHaveTextContent("$180,000.00");
    expect(screen.queryByText(MESSAGES.loadFailedHeading)).toBeNull();
  });
});

describe("large text", () => {
  it("lets the amount wrap under the name, keeps every amount whole on one line, and caps the chart's side labels", async () => {
    setFontScale(2);
    startNetWorthServer();
    await loaded();
    await screen.findByTestId("net-worth-chart");
    const row = within(screen.getByTestId("net-worth-line-a1")).getByText("Test Account 1").parent;
    expect(StyleSheet.flatten(row?.props.style).flexWrap).toBe("wrap");
    for (const amount of [screen.getByTestId("net-worth-total"), screen.getByTestId("net-worth-assets"), screen.getByTestId("net-worth-liabilities"), ...screen.getAllByTestId("net-worth-group-total"), ...screen.getAllByTestId("net-worth-line-amount")]) {
      expect(amount.props.adjustsFontSizeToFit).toBe(true);
      expect(amount.props.numberOfLines).toBe(1);
      expect(StyleSheet.flatten(amount.props.style)).toMatchObject({ flexShrink: 1, minWidth: 0 });
    }
    expect(within(screen.getByTestId("net-worth-line-a1")).getByTestId("net-worth-line-note").props.numberOfLines).toBeUndefined();
    expect(within(screen.getByTestId("net-worth-chart")).getAllByText(/^\$/, { includeHiddenElements: true })[0].props.maxFontSizeMultiplier).toBe(NET_WORTH_AXIS_MAX_FONT_SCALE);
  });

  it("lets a history row's amount drop under its date instead of squeezing the date to a letter a line", async () => {
    setFontScale(2);
    startNetWorthServer();
    await loaded();
    await fireEvent.press(await screen.findByTestId("net-worth-values-toggle"));
    const summaryRow = within(screen.getByTestId("net-worth-values")).getByLabelText(new RegExp(`^${MESSAGES.start.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}, `));
    const dayRow = within(screen.getByTestId("net-worth-values-list")).getAllByText(/^[A-Z][a-z]{2} \d{1,2}, \d{4}$/)[0].parent;
    expect(StyleSheet.flatten(summaryRow.props.style).flexWrap).toBe("wrap");
    expect(StyleSheet.flatten(dayRow?.props.style).flexWrap).toBe("wrap");
    for (const amount of [...within(screen.getByTestId("net-worth-values")).getAllByText(/^-?\$/), ...within(screen.getByTestId("net-worth-values-list")).getAllByText(/^-?\$/)]) {
      expect(amount.props.adjustsFontSizeToFit).toBe(true);
      expect(amount.props.numberOfLines).toBe(1);
      expect(StyleSheet.flatten(amount.props.style)).toMatchObject({ flexShrink: 1, minWidth: 0 });
    }
  });

  it("covers history amounts of both signs", async () => {
    setFontScale(2);
    const points = historyPoints(4).map((point, index) => (index % 2 === 0 ? { ...point, net_cents: -point.net_cents } : point));
    startNetWorthServer(aNetWorth(), { "3m": aHistory("3m", points) });
    await loaded();
    await fireEvent.press(await screen.findByTestId("net-worth-values-toggle"));
    const amounts = [...within(screen.getByTestId("net-worth-values-list")).getAllByText(/^-?\$/)];
    expect(amounts.some((amount) => amount.props.children.startsWith("-$"))).toBe(true);
    for (const amount of amounts) {
      expect(amount.props.adjustsFontSizeToFit).toBe(true);
      expect(amount.props.numberOfLines).toBe(1);
      expect(StyleSheet.flatten(amount.props.style)).toMatchObject({ flexShrink: 1, minWidth: 0 });
    }
  });

  it("keeps the longest supported amount whole on one line", async () => {
    setFontScale(FIT_MONEY_LARGEST_TEXT_SCALE);
    startNetWorthServer(aNetWorth({ net_cents: -99_999_999_999_999 }));
    await loaded();
    const total = screen.getByTestId("net-worth-total");
    expect(total).toHaveTextContent(FIT_MONEY_WORST_CASE);
    expect(total.props.numberOfLines).toBe(1);
    expect(total.props.minimumFontScale).toBe(FIT_MONEY_MIN_FONT_SCALE);
  });

  it("has a floor low enough for the longest amount in the headline at the largest text size on the narrowest phone", () => {
    // Screen padding and card padding are both spacing.lg; the card also has a border each side.
    const room = FIT_MONEY_NARROWEST_SCREEN_WIDTH - 2 * spacing.lg - 2 * spacing.lg - 2 * NET_WORTH_CARD_BORDER_WIDTH;
    const widestAtFloor = FIT_MONEY_WORST_CASE.length * FIT_MONEY_GLYPH_WIDTH_EM * fontSize.xl * FIT_MONEY_LARGEST_TEXT_SCALE * FIT_MONEY_MIN_FONT_SCALE;
    expect(widestAtFloor).toBeLessThan(room);
  });

  it("draws an amount longer than that at full size, wrapping after a comma, so it stays readable and no digit is hidden", async () => {
    setFontScale(FIT_MONEY_LARGEST_TEXT_SCALE);
    startNetWorthServer(aNetWorth({ net_cents: -999_999_999_999_999 }));
    await loaded();
    const total = screen.getByTestId("net-worth-total");
    expect(total.props.numberOfLines).toBe(FIT_MONEY_LONG_MAX_LINES);
    expect(total.props.children.replaceAll("\u200B", "")).toBe("-$9,999,999,999,999.99");
    expect(StyleSheet.flatten(total.props.style).fontSize).toBe(fontSize.xl);
  });

  it("sizes the chart's side-label column from every label, so a narrower label of the same length can't set the width", async () => {
    startNetWorthServer();
    await loaded();
    const chart = await screen.findByTestId("net-worth-chart");
    const labels = within(chart).getAllByText(/^-?\$/, { includeHiddenElements: true }).filter((node) => node.props.testID !== "net-worth-axis-sizer");
    const sizers = within(chart).getAllByTestId("net-worth-axis-sizer", { includeHiddenElements: true });
    expect(sizers.map((sizer) => sizer.props.children)).toEqual(labels.map((label) => label.props.children));
  });
});

describe("a property's value", () => {
  async function openSheet(name: string) {
    await fireEvent.press(screen.getByRole("button", { name }));
    return screen.findByTestId("form-sheet");
  }

  it("offers to add a value when there is none and to edit it when there is", async () => {
    startNetWorthServer(aNetWorth({
      groups: [{
        key: "property", classification: "asset", total_cents: 100,
        lines: [
          aLine({ source: "property", id: "p1", name: "Test Property 1", amount_cents: null, as_of: null, in_total: false }),
          aLine({ source: "property", id: "p2", name: "Test Property 2", amount_cents: 20_000_000 }),
        ],
      }],
    }));
    await loaded();
    expect(screen.getByRole("button", { name: MESSAGES.addValueLabel("Test Property 1") })).toHaveTextContent(MSG.addValue);
    expect(screen.getByRole("button", { name: MESSAGES.editValueLabel("Test Property 2") })).toHaveTextContent(MSG.editValue);
  });

  it("opens with the current value, in dollars", async () => {
    startNetWorthServer();
    await loaded();
    await openSheet(MESSAGES.editValueLabel("Test Property 1"));
    expect(valueField()).toHaveDisplayValue("290000");
  });

  it("names each button with the words it shows, so Voice Control can say them", () => {
    expect(MESSAGES.editValueLabel("Test Property 1")).toContain(MSG.editValue);
    expect(MESSAGES.addValueLabel("Test Property 1")).toContain(MSG.addValue);
    expect(MESSAGES.updateLoanLabel("Test Mortgage 1")).toContain(MSG.update);
  });

  it("opens the sheet beside the scrolling page, not inside it, so a tap on Save is not spent closing the keyboard", async () => {
    startNetWorthServer();
    await loaded();
    const page = screen.getByTestId("net-worth-screen");
    expect(page.props.keyboardShouldPersistTaps).toBe("handled");
    await openSheet(MESSAGES.editValueLabel("Test Property 1"));
    expect(within(page).queryByTestId("form-sheet")).toBeNull();
  });

  it("saves what is typed as cents, closes, says so, and shows the new figures", async () => {
    const server = startNetWorthServer();
    await loaded();
    await openSheet(MESSAGES.editValueLabel("Test Property 1"));
    const field = valueField();
    await fireEvent.changeText(field, "300000.5");
    server.netWorth = aNetWorth({ net_cents: 19_000_050 });
    await fireEvent.press(screen.getByRole("button", { name: MSG.save }));
    await screen.findByText(MESSAGES.valueSavedFor("Test Property 1"));
    expect(server.valueWrites).toEqual([{ propertyId: "p1", estimated_value_cents: 30_000_050 }]);
    expect(screen.queryByTestId("form-sheet")).toBeNull();
    await waitFor(() => expect(screen.getByTestId("net-worth-total")).toHaveTextContent("$190,000.50"));
  });

  it("keeps Save off for a blank or unreadable amount and says what is wrong with the latter", async () => {
    const server = startNetWorthServer();
    await loaded();
    await openSheet(MESSAGES.editValueLabel("Test Property 1"));
    const field = valueField();
    await fireEvent.changeText(field, "");
    expect(screen.getByRole("button", { name: MSG.save }).props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(field, "12abc");
    expect(screen.getByRole("button", { name: MSG.save }).props.accessibilityState.disabled).toBe(true);
    expect(screen.getByText(/dollars and cents/i)).toBeTruthy();
    expect(server.valueWrites).toHaveLength(0);
  });

  it("removes the value, says so, and never shows Remove for a property with none", async () => {
    const server = startNetWorthServer();
    await loaded();
    await openSheet(MESSAGES.editValueLabel("Test Property 1"));
    await fireEvent.press(screen.getByRole("button", { name: MSG.removeValue }));
    await screen.findByText(MESSAGES.valueRemovedFor("Test Property 1"));
    expect(server.valueWrites).toEqual([{ propertyId: "p1", estimated_value_cents: null }]);
  });

  it("has no Remove when there is no value to remove", async () => {
    startNetWorthServer(aNetWorth({
      groups: [{ key: "property", classification: "asset", total_cents: 0, lines: [aLine({ source: "property", id: "p1", name: "Test Property 1", amount_cents: null, as_of: null, in_total: false })] }],
    }));
    await loaded();
    await openSheet(MESSAGES.addValueLabel("Test Property 1"));
    expect(screen.queryByRole("button", { name: MSG.removeValue })).toBeNull();
  });

  it("sends one request when Save is pressed twice at once, and shows it working", async () => {
    const server = startNetWorthServer();
    await loaded();
    await openSheet(MESSAGES.editValueLabel("Test Property 1"));
    await fireEvent.changeText(valueField(), "310000");
    const writes = holdAndCountWrites();
    const button = screen.getByRole("button", { name: MSG.save });
    const onPress = button.props.onClick ?? button.props.onPress;
    await act(async () => {
      onPress({});
      onPress({});
    });
    const busy = await screen.findByRole("button", { name: MSG.saving });
    expect(busy.props.accessibilityState).toMatchObject({ busy: true });
    expect(screen.getByRole("button", { name: MSG.removeValue }).props.accessibilityState.disabled).toBe(true);
    expect(writes.attempts).toHaveLength(1);
    await act(async () => writes.release());
    await screen.findByText(MESSAGES.valueSavedFor("Test Property 1"));
    expect(server.valueWrites).toHaveLength(1);
  });

  it("keeps the sheet open with the server's reason when the save is refused", async () => {
    const server = startNetWorthServer();
    server.failValueWritesWith = 422;
    await loaded();
    await openSheet(MESSAGES.editValueLabel("Test Property 1"));
    const field = valueField();
    await fireEvent.changeText(field, "310000");
    await fireEvent.press(screen.getByRole("button", { name: MSG.save }));
    await screen.findByText("Use dollars and cents, like 84.20.");
    expect(screen.getByTestId("form-sheet")).toBeTruthy();
    expect(screen.queryByText(MESSAGES.valueSavedFor("Test Property 1"))).toBeNull();
  });

  it("says the save failed in the app's words for any other failure", async () => {
    const server = startNetWorthServer();
    server.failValueWritesWith = 500;
    await loaded();
    await openSheet(MESSAGES.editValueLabel("Test Property 1"));
    const field = valueField();
    await fireEvent.changeText(field, "310000");
    await fireEvent.press(screen.getByRole("button", { name: MSG.save }));
    await screen.findByText(MSG.valueSaveFailed);
  });

  it("reads and writes a comma keypad's own decimal separator", async () => {
    jest.spyOn(localeSeparator, "localeDecimalSeparator").mockReturnValue(",");
    const server = startNetWorthServer(aNetWorth({
      groups: [{ key: "property", classification: "asset", total_cents: 100, lines: [aLine({ source: "property", id: "p1", name: "Test Property 1", amount_cents: 29_000_050 })] }],
    }));
    await loaded();
    await openSheet(MESSAGES.editValueLabel("Test Property 1"));
    expect(valueField()).toHaveDisplayValue("290000,5");
    await fireEvent.changeText(valueField(), "300000,5");
    await fireEvent.press(screen.getByRole("button", { name: MSG.save }));
    await screen.findByText(MESSAGES.valueSavedFor("Test Property 1"));
    expect(server.valueWrites).toEqual([{ propertyId: "p1", estimated_value_cents: 30_000_050 }]);
  });
});

describe("spoken amounts", () => {
  it("says minus for a negative amount in any currency", () => {
    expect(spokenBalance(-12_345, "USD")).toBe("minus 123 dollars and 45 cents");
    expect(spokenBalance(-5_000, "EUR")).toBe("minus €50.00");
    expect(spokenBalance(5_000, "EUR")).toBe("€50.00");
  });
});
