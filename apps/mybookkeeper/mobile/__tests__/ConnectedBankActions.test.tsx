import { PLAID_INVESTMENTS_UNAVAILABLE_DETAIL } from "@mybookkeeper/api-client/constants/plaidNotConfigured";
import { PLAID_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/plaidMessages";
import api from "@platform/core/lib/api";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Alert } from "react-native";
import { BANK_CONNECTION_MESSAGES as MESSAGES } from "../src/constants/bankConnections";
import FinancialAccountsScreen from "../src/features/financialAccounts/FinancialAccountsScreen";
import { aLinkSuccess, fakePlaidLink, finishLink, resetFakePlaidLink } from "../test-support/fakePlaidLinkSdk";
import { holdAndCountWrites } from "../test-support/holdAndCountWrites";
import { aPlaidItem, bodyOfRequest, requestsTo, startPlaidServer, type PlaidServer } from "../test-support/plaidServer";
import { dismissAlert, pressAlertButton } from "../test-support/pressAlertButton";
import { renderScreen, resetSignedInStore } from "../test-support/renderScreen";

jest.mock("expo-router", () => ({
  useIsFocused: () => false, useFocusEffect: () => undefined,
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const originalAdapter = api.defaults.adapter;
const working = aPlaidItem({ id: "p1", institution_name: "Test Bank" });
const syncLabel = MESSAGES.syncLabel("Test Bank");
const disconnectLabel = MESSAGES.disconnectLabel("Test Bank");

beforeEach(() => {
  resetSignedInStore();
  resetFakePlaidLink();
  jest.clearAllMocks();
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  jest.restoreAllMocks();
});

async function show(initial: Parameters<typeof startPlaidServer>[0] = { items: [working] }): Promise<PlaidServer> {
  const server = startPlaidServer(initial);
  await renderScreen(<FinancialAccountsScreen />);
  await screen.findByTestId("connected-banks-section");
  await waitFor(() => expect(server.workspacesAnswered).toBeGreaterThan(0));
  await waitFor(() => expect(screen.queryByTestId("connected-banks-skeleton")).toBeNull());
  return server;
}

describe("Sync now", () => {
  it("is offered for a working bank only, and never to someone who may only look", async () => {
    await show({ items: [working, aPlaidItem({ id: "p2", institution_name: "Other Bank", status: "login_required" })] });
    expect(await screen.findByRole("button", { name: syncLabel })).toBeTruthy();
    expect(screen.queryByRole("button", { name: MESSAGES.syncLabel("Other Bank") })).toBeNull();
    expect(screen.getByRole("button", { name: MESSAGES.reconnectLabel("Other Bank") })).toBeTruthy();
  });

  it("is hidden from a viewer along with Disconnect", async () => {
    await show({ items: [working], role: "viewer" });
    expect(screen.queryByRole("button", { name: syncLabel })).toBeNull();
    expect(screen.queryByRole("button", { name: disconnectLabel })).toBeNull();
  });

  it("syncs that bank and says what came in", async () => {
    const server = await show();
    server.syncResult = { added: 3, modified: 1, removed: 0, matched_existing: 0, transfers_matched: 0, status: "active" };
    await fireEvent.press(await screen.findByRole("button", { name: syncLabel }));
    expect(await screen.findByText("Synced: 3 new, 1 updated.")).toBeTruthy();
    expect(requestsTo(server, "/plaid/items/p1/sync", "post")).toHaveLength(1);
  });

  it("says when nothing was new", async () => {
    await show();
    await fireEvent.press(await screen.findByRole("button", { name: syncLabel }));
    expect(await screen.findByText("Synced. Nothing new.")).toBeTruthy();
  });

  it("says the bank wants a sign-in when the sync finds that out", async () => {
    const server = await show();
    server.syncResult = { added: 0, modified: 0, removed: 0, matched_existing: 0, transfers_matched: 0, status: "login_required" };
    await fireEvent.press(await screen.findByRole("button", { name: syncLabel }));
    expect(await screen.findByText(MSG.needsSignIn)).toBeTruthy();
  });

  it.each([
    ["the bank wanting a sign-in again", { status: 409, detail: "login required" }, MSG.needsSignIn],
    ["too many syncs", { status: 429, detail: "Too many attempts" }, MSG.tooManyAttempts],
    ["a refusal for a viewer", { status: 403, detail: "Forbidden" }, MESSAGES.syncViewOnly],
    ["a server error", { status: 500, detail: "boom" }, MSG.syncFailed],
  ])("tells %s", async (_case, failure, message) => {
    const server = await show();
    server.failNextWrite = failure;
    await fireEvent.press(await screen.findByRole("button", { name: syncLabel }));
    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.getByRole("button", { name: syncLabel })).toBeEnabled();
  });

  it("reloads the list when the connection is already gone", async () => {
    const server = await show();
    const loadsBefore = requestsTo(server, "/plaid/items").length;
    server.failNextWrite = { status: 404, detail: "Bank connection not found" };
    await fireEvent.press(await screen.findByRole("button", { name: syncLabel }));
    expect(await screen.findByText(MESSAGES.connectionGone)).toBeTruthy();
    await waitFor(() => expect(requestsTo(server, "/plaid/items")).not.toHaveLength(loadsBefore));
  });

  it("shows the wait from the tap, and starts one sync for two quick taps", async () => {
    const server = await show();
    const held = holdAndCountWrites();
    const button = await screen.findByRole("button", { name: syncLabel });
    await act(async () => {
      void fireEvent.press(button);
      void fireEvent.press(button);
    });
    expect(await screen.findByRole("button", { name: `${syncLabel}, ${MSG.syncing}` })).toBeDisabled();
    expect(screen.getByRole("button", { name: disconnectLabel })).toBeDisabled();
    expect(held.attempts).toHaveLength(1);
    await act(async () => held.release());
    await screen.findByText("Synced. Nothing new.");
    expect(requestsTo(server, "/plaid/items/p1/sync", "post")).toHaveLength(1);
  });
});

describe("Disconnect", () => {
  it("asks first, and does nothing when the person backs out", async () => {
    const alert = jest.spyOn(Alert, "alert");
    const server = await show();
    await fireEvent.press(await screen.findByRole("button", { name: disconnectLabel }));
    expect(alert.mock.calls.at(-1)?.slice(0, 2)).toEqual([MSG.disconnectTitle, MSG.disconnectDescription]);
    await pressAlertButton(alert, "Cancel");
    expect(requestsTo(server, "/plaid/items/p1", "delete")).toHaveLength(0);
    expect(screen.getByRole("button", { name: disconnectLabel })).toBeEnabled();
  });

  it("treats Android's Back on the question as keeping the bank", async () => {
    const alert = jest.spyOn(Alert, "alert");
    const server = await show();
    await fireEvent.press(await screen.findByRole("button", { name: disconnectLabel }));
    await dismissAlert(alert);
    expect(requestsTo(server, "/plaid/items/p1", "delete")).toHaveLength(0);
  });

  it("disconnects it, says so, and drops it from the list", async () => {
    const alert = jest.spyOn(Alert, "alert");
    const server = await show();
    await fireEvent.press(await screen.findByRole("button", { name: disconnectLabel }));
    await pressAlertButton(alert, MSG.disconnect);
    expect(await screen.findByText(MSG.disconnected)).toBeTruthy();
    expect(requestsTo(server, "/plaid/items/p1", "delete")).toHaveLength(1);
    await waitFor(() => expect(screen.queryByTestId("connected-bank-row")).toBeNull());
  });

  it("shows the wait on the button while it is on its way", async () => {
    const alert = jest.spyOn(Alert, "alert");
    await show();
    await fireEvent.press(await screen.findByRole("button", { name: disconnectLabel }));
    const held = holdAndCountWrites();
    await pressAlertButton(alert, MSG.disconnect);
    expect(await screen.findByRole("button", { name: `${disconnectLabel}, ${MESSAGES.disconnecting}` })).toBeDisabled();
    expect(screen.getByRole("button", { name: syncLabel })).toBeDisabled();
    await act(async () => held.release());
    await screen.findByText(MSG.disconnected);
  });

  it("keeps the bank and says the server refused when it did", async () => {
    const alert = jest.spyOn(Alert, "alert");
    const server = await show();
    server.failNextWrite = { status: 500, detail: "boom" };
    await fireEvent.press(await screen.findByRole("button", { name: disconnectLabel }));
    await pressAlertButton(alert, MSG.disconnect);
    expect(await screen.findByText(MSG.disconnectFailed)).toBeTruthy();
    expect(screen.getByRole("button", { name: disconnectLabel })).toBeEnabled();
  });

  it("calls a bank that was already gone done, and reloads the list", async () => {
    const alert = jest.spyOn(Alert, "alert");
    const server = await show();
    const loadsBefore = requestsTo(server, "/plaid/items").length;
    server.failNextWrite = { status: 404, detail: "Bank connection not found" };
    await fireEvent.press(await screen.findByRole("button", { name: disconnectLabel }));
    await pressAlertButton(alert, MSG.disconnect);
    expect(await screen.findByText(MESSAGES.alreadyDisconnected)).toBeTruthy();
    await waitFor(() => expect(requestsTo(server, "/plaid/items")).not.toHaveLength(loadsBefore));
  });
});

describe("Add investments", () => {
  const needsConsent = aPlaidItem({ id: "p1", institution_name: "Test Bank", investments_status: "consent_required" });
  const addLabel = MESSAGES.addInvestmentsLabel("Test Bank");

  it("is offered, with its note, only when the bank holds investments it hasn't shared", async () => {
    await show({ items: [needsConsent, aPlaidItem({ id: "p2", institution_name: "Other Bank", investments_status: "active", holdings_synced_at: null })] });
    expect(await screen.findByRole("button", { name: addLabel })).toBeTruthy();
    expect(screen.getByText(MSG.investmentsConsentNeeded)).toBeTruthy();
    expect(screen.queryByRole("button", { name: MESSAGES.addInvestmentsLabel("Other Bank") })).toBeNull();
  });

  it("opens Link on that bank asking for investments, and tells the server it's done", async () => {
    const server = await show({ items: [needsConsent] });
    await fireEvent.press(await screen.findByRole("button", { name: addLabel }));
    await waitFor(() => expect(fakePlaidLink.opened).toEqual(["link-sandbox-1"]));
    expect(requestsTo(server, "/plaid/link-token", "post").map(bodyOfRequest)).toEqual([{ item_id: "p1", platform: "ios", add_investments: true }]);
    expect(screen.getByRole("button", { name: MSG.connect })).toBeDisabled();

    await act(async () => finishLink(aLinkSuccess([])));
    expect(await screen.findByText(MSG.investmentsAdded)).toBeTruthy();
    expect(requestsTo(server, "/plaid/items/p1/reconnected", "post")).toHaveLength(1);
  });

  it("can't disconnect a bank while Link is open for it", async () => {
    await show({ items: [aPlaidItem({ id: "p1", institution_name: "Test Bank", status: "login_required" })] });
    await fireEvent.press(await screen.findByRole("button", { name: MESSAGES.reconnectLabel("Test Bank") }));
    await waitFor(() => expect(fakePlaidLink.opened).toHaveLength(1));
    expect(screen.getByRole("button", { name: disconnectLabel })).toBeDisabled();
  });

  it("asks for no investments when only reconnecting", async () => {
    const server = await show({ items: [aPlaidItem({ id: "p1", institution_name: "Test Bank", status: "login_required" })] });
    await fireEvent.press(await screen.findByRole("button", { name: MESSAGES.reconnectLabel("Test Bank") }));
    await waitFor(() => expect(fakePlaidLink.opened).toHaveLength(1));
    expect(requestsTo(server, "/plaid/link-token", "post").map(bodyOfRequest)).toEqual([{ item_id: "p1", platform: "ios" }]);
  });

  it("says this server can't sync investments when it refuses the consent", async () => {
    const server = await show({ items: [needsConsent] });
    server.failNextLinkToken = { status: 503, detail: PLAID_INVESTMENTS_UNAVAILABLE_DETAIL };
    await fireEvent.press(await screen.findByRole("button", { name: addLabel }));
    expect(await screen.findByText(MSG.investmentsNotEnabled)).toBeTruthy();
    expect(screen.getByRole("button", { name: addLabel })).toBeEnabled();
  });
});
