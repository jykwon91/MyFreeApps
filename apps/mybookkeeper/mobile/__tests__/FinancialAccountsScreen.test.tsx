import api from "@platform/core/lib/api";
import { router } from "expo-router";
import { financialAccountsApi } from "@mybookkeeper/api-client/store/financialAccountsApi";
import { baseApi } from "@platform/core/store/baseApi";
import { setFontScale } from "@platform/mobile/test-support/fontScale";
import { SHOWING_LAST_LOADED_MESSAGE, ToastProvider } from "@platform/mobile";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { Provider } from "react-redux";
import { FINANCIAL_ACCOUNT_LIST_TEXT as TEXT } from "@mybookkeeper/api-client/constants/financialAccountListText";
import { PLAID_MESSAGES } from "@mybookkeeper/api-client/constants/plaidMessages";
import { FINANCIAL_ACCOUNT_MESSAGES as MESSAGES, FINANCIAL_ACCOUNT_SKELETON_SECTIONS } from "../src/constants/financialAccounts";
import FinancialAccountsScreen from "../src/features/financialAccounts/FinancialAccountsScreen";
import { workspaceChosen } from "../src/features/workspace/workspaceSlice";
import { session } from "../src/lib/session";
import { store } from "../src/lib/store";
import { anAccount, startFinancialAccountsServer } from "../test-support/financialAccountsServer";
import { holdReads } from "../test-support/holdReads";

jest.mock("expo-router", () => ({
  useIsFocused: () => false, useFocusEffect: () => undefined,
  router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const originalAdapter = api.defaults.adapter;

beforeEach(() => {
  session.tokenStore.set("token");
  store.dispatch(baseApi.util.resetApiState());
  store.dispatch(workspaceChosen("w1"));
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
        <FinancialAccountsScreen />
      </ToastProvider>
    </Provider>,
  );
}

const checking = anAccount();
const savings = anAccount({ id: "a2", name: "Rainy Day", account_type: "savings", institution_name: "Ally", mask: null, current_balance_cents: -2500, balance_as_of: "2026-12-01" });
const card = anAccount({
  id: "a3", name: "Sapphire", account_type: "credit_card", classification: "liability", mask: "0042",
  current_balance_cents: 84210, balance_as_of: "2026-12-17", plaid_item_id: "p1",
});
const loan = anAccount({
  id: "a4", name: "Rental Loan", account_type: "loan", classification: "liability", institution_name: null, mask: null,
  current_balance_cents: null, balance_as_of: null,
});
const old = anAccount({ id: "a5", name: "Old Savings", account_type: "savings", institution_name: "Wells", mask: null, current_balance_cents: 5000, balance_as_of: "2025-01-01", closed_on: "2026-06-30" });
const usdTotals = { currency: "USD", assets_cents: 121_000, liabilities_cents: 84_210, net_cents: 36_790 };

describe("the financial accounts list", () => {
  it("keeps the balance beside the name at the normal text size", async () => {
    startFinancialAccountsServer({ items: [card], totals: [usdTotals] });
    await show();
    await screen.findByText("Sapphire ··0042");
    expect(StyleSheet.flatten(screen.getByTestId("financial-account-row-title").props.style).flexDirection).toBe("row");
  });

  it("shows each account's name, balance exactly as the website writes it, and since when", async () => {
    startFinancialAccountsServer({ items: [checking, savings, card, loan, old], totals: [usdTotals] });
    await show();
    await screen.findByText("Everyday Checking ··4821");
    const rows = screen.getAllByTestId("financial-account-row");
    expect(rows).toHaveLength(5);
    const row = (name: string) => within(rows.find((candidate) => within(candidate).queryByText(name))!);
    expect(row("Everyday Checking ··4821").getByText("$1,234.56")).toBeTruthy();
    expect(row("Everyday Checking ··4821").getByText("as of Dec 18, 2026")).toBeTruthy();
    expect(row("Everyday Checking ··4821").getByText("Checking · Chase")).toBeTruthy();
    expect(row("Rainy Day").getByText("-$25.00")).toBeTruthy();
    expect(row("Sapphire ··0042").getByText("Credit card · Chase · Synced from your bank")).toBeTruthy();
    expect(row("Rental Loan").getByText("—")).toBeTruthy();
    expect(row("Rental Loan").getByText("No balance yet")).toBeTruthy();
    expect(row("Old Savings").getByText("Closed Jun 30, 2026")).toBeTruthy();
  });

  it("groups them into what you have, what you owe and closed, in that order", async () => {
    startFinancialAccountsServer({ items: [old, card, checking], totals: [usdTotals] });
    await show();
    await screen.findByText("Everyday Checking ··4821");
    const headings = screen.getAllByRole("header").map((node) => node.props.children);
    expect(headings).toEqual([PLAID_MESSAGES.sectionTitle, TEXT.assets, TEXT.liabilities, TEXT.closed]);
  });

  it("leaves out a section with no accounts", async () => {
    startFinancialAccountsServer({ items: [checking], totals: [usdTotals] });
    await show();
    await screen.findByText("Everyday Checking ··4821");
    expect(screen.queryByText(TEXT.liabilities)).toBeNull();
    expect(screen.queryByText(TEXT.closed)).toBeNull();
  });

  it("shows the totals, each in its own currency, with the currency named once there are several", async () => {
    startFinancialAccountsServer({
      items: [checking],
      totals: [{ currency: "EUR", assets_cents: 10_000, liabilities_cents: 0, net_cents: 10_000 }, usdTotals],
    });
    await show();
    await screen.findByText("Everyday Checking ··4821");
    expect(screen.getAllByText(`${TEXT.totalNet} (EUR)`)).toHaveLength(1);
    expect(screen.getByText(`${TEXT.totalAssets} (USD)`)).toBeTruthy();
    expect(screen.getByText(`${TEXT.totalLiabilities} (USD)`)).toBeTruthy();
    expect(screen.getAllByText("€100.00").length).toBeGreaterThan(0);
    expect(screen.getByText("$367.90")).toBeTruthy();
    expect(screen.getByText("$842.10")).toBeTruthy();
    expect(screen.getByText(TEXT.totalsNote)).toBeTruthy();
  });

  it("names the totals plainly when there is one currency", async () => {
    startFinancialAccountsServer({ items: [checking], totals: [usdTotals] });
    await show();
    await screen.findByText(TEXT.totalNet);
    expect(screen.getByText(TEXT.totalAssets)).toBeTruthy();
    expect(screen.getByText(TEXT.totalLiabilities)).toBeTruthy();
  });

  it("says to enter a balance when no account has one, instead of showing totals", async () => {
    startFinancialAccountsServer({ items: [loan], totals: [] });
    await show();
    await screen.findByText("Rental Loan");
    expect(screen.getByText(TEXT.noTotalsYet)).toBeTruthy();
    expect(screen.queryByTestId("financial-accounts-totals")).toBeNull();
  });

  it("offers only in-app actions and never points at the website", async () => {
    startFinancialAccountsServer({ items: [checking, card], totals: [usdTotals] });
    await show();
    await screen.findByText("Everyday Checking ··4821");
    await screen.findByRole("button", { name: PLAID_MESSAGES.connect });
    expect(screen.getAllByRole("button").map((button) => button.props.accessibilityLabel ?? null).filter(Boolean).join(" ")).not.toMatch(/website|web|online/i);
    expect(screen.queryByText(/website|web|online/i)).toBeNull();
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });

  it("explains an empty list in the app's own words, pointing at Connect", async () => {
    startFinancialAccountsServer({ items: [], totals: [] });
    await show();
    await screen.findByText(MESSAGES.noneHeading);
    await screen.findByRole("button", { name: PLAID_MESSAGES.connect });
    expect(screen.getByText(MESSAGES.noneBodyWriter)).toBeTruthy();
    expect(screen.queryByText(/website|web|online/i)).toBeNull();
  });
});

describe("large text", () => {
  it("stacks the balance under the name and shows the whole name and details", async () => {
    setFontScale(2);
    startFinancialAccountsServer({ items: [card], totals: [usdTotals] });
    await show();
    await screen.findByText("Sapphire ··0042");
    const row = within(screen.getByTestId("financial-account-row"));
    expect(row.getByText("Sapphire ··0042").props.numberOfLines).toBeUndefined();
    expect(row.getByText("Credit card · Chase · Synced from your bank").props.numberOfLines).toBeUndefined();
    expect(row.getByText("$842.10")).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByTestId("financial-account-row-title").props.style).flexDirection).toBe("column");
  });
});

describe("loading and failing", () => {
  it("shows a skeleton shaped like the loaded screen, then replaces it", async () => {
    startFinancialAccountsServer({ items: [checking], totals: [usdTotals] });
    holdReads();
    await show();
    await screen.findByTestId("financial-accounts-skeleton");
    expect(screen.getByTestId("financial-accounts-skeleton-totals")).toBeTruthy();
    expect(screen.getAllByTestId("financial-accounts-skeleton-section")).toHaveLength(FINANCIAL_ACCOUNT_SKELETON_SECTIONS.length);
    expect(screen.getAllByTestId("financial-accounts-skeleton-row")).toHaveLength(FINANCIAL_ACCOUNT_SKELETON_SECTIONS.flat().length);
  });

  it("opens the transactions filed under an account, closed ones included", async () => {
    startFinancialAccountsServer({ items: [checking, old], totals: [usdTotals] });
    await show();
    await fireEvent.press(await screen.findByRole("button", { name: "View transactions, Everyday Checking ··4821" }));
    expect(router.navigate).toHaveBeenLastCalledWith(expect.stringContaining("/money?segment=transactions"));
    expect(router.navigate).toHaveBeenLastCalledWith(expect.stringContaining("account=a1"));

    await fireEvent.press(screen.getByRole("button", { name: "View transactions, Old Savings" }));
    expect(router.navigate).toHaveBeenLastCalledWith(expect.stringContaining("account=a5"));
  });

  it("drops the skeleton once the accounts load", async () => {
    startFinancialAccountsServer({ items: [checking], totals: [usdTotals] });
    await show();
    await screen.findByText("Everyday Checking ··4821");
    expect(screen.queryByTestId("financial-accounts-skeleton")).toBeNull();
  });

  it("says it couldn't load and tries again on request", async () => {
    const server = startFinancialAccountsServer({ items: [checking], totals: [usdTotals] });
    server.failReadsWith = 500;
    await show();
    await screen.findByText(MESSAGES.couldntLoad);
    server.failReadsWith = null;
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.tryAgain }));
    expect(screen.queryByTestId("financial-accounts-skeleton")).toBeNull();
    await screen.findByText("Everyday Checking ··4821");
    expect(screen.queryByText(MESSAGES.couldntLoad)).toBeNull();
  });

  it("keeps showing the accounts it has when a refresh fails", async () => {
    const server = startFinancialAccountsServer({ items: [checking], totals: [usdTotals] });
    await show();
    await screen.findByText("Everyday Checking ··4821");
    server.failReadsWith = 500;
    await act(async () => {
      await store.dispatch(financialAccountsApi.util.invalidateTags([{ type: "FinancialAccount", id: "LIST" }]));
    });
    await screen.findByText(SHOWING_LAST_LOADED_MESSAGE);
    expect(screen.getByText("Everyday Checking ··4821")).toBeTruthy();
    expect(screen.queryByText(MESSAGES.couldntLoad)).toBeNull();
  });
});
