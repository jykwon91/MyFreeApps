import { PLAID_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/plaidMessages";
import api from "@platform/core/lib/api";
import { reportClientError } from "@platform/mobile/src/errorReporting/errorReporter";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { Alert, Platform } from "react-native";
import { PLAID_CONNECT_FAILURE_MESSAGES as FAILURE } from "@mybookkeeper/api-client/constants/plaidConnectFailure";
import { BANK_CONNECTION_MESSAGES as MESSAGES, LEAVE_MATCH_COPY, PLAID_LINK_LOAD_TIMEOUT_MS } from "../src/constants/bankConnections";
import { FINANCIAL_ACCOUNT_MESSAGES } from "../src/constants/financialAccounts";
import FinancialAccountsScreen from "../src/features/financialAccounts/FinancialAccountsScreen";
import { aLinkSuccess, fakePlaidLink, emitLinkEvent, finishLink, leaveLink, resetFakePlaidLink } from "../test-support/fakePlaidLinkSdk";
import { anAccount } from "../test-support/financialAccountsServer";
import { aPlaidItem, bodyOfRequest, requestsTo, startPlaidServer, type PlaidServer } from "../test-support/plaidServer";
import { pressAlertButton } from "../test-support/pressAlertButton";
import { renderScreen, resetSignedInStore } from "../test-support/renderScreen";
import { withFakeTimers } from "../test-support/withFakeTimers";

jest.mock("expo-router", () => ({
  useIsFocused: () => false, useFocusEffect: () => undefined,
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@platform/mobile/src/errorReporting/errorReporter", () => ({
  ...jest.requireActual("@platform/mobile/src/errorReporting/errorReporter"),
  reportClientError: jest.fn(),
}));

const originalAdapter = api.defaults.adapter;
const originalOS = Platform.OS;

const checking = anAccount({ id: "a1", name: "Everyday Checking", institution_name: "Test Bank", mask: "1111" });
const linkAccounts = [
  { id: "pa1", name: "Test Checking", mask: "1111", type: "depository", subtype: "checking" },
  { id: "pa2", name: "Test Card", mask: "2222", type: "credit", subtype: "credit card" },
];

beforeEach(() => {
  resetSignedInStore();
  resetFakePlaidLink();
  jest.clearAllMocks();
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  Platform.OS = originalOS;
  jest.restoreAllMocks();
});

async function show(server: PlaidServer): Promise<PlaidServer> {
  await renderScreen(<FinancialAccountsScreen />);
  await screen.findByTestId("connected-banks-section");
  await waitFor(() => expect(requestsTo(server, "/plaid/items")).toHaveLength(1));
  await waitFor(() => expect(screen.queryByTestId("connected-banks-skeleton")).toBeNull());
  // The role arrives with the workspace list; until then nothing is offered.
  await waitFor(() => expect(server.workspacesAnswered).toBeGreaterThan(0));
  if (server.role !== "viewer") await screen.findByRole("button", { name: MSG.connect });
  return server;
}

async function connectABank(server: PlaidServer): Promise<void> {
  await fireEvent.press(await screen.findByRole("button", { name: MSG.connect }));
  await waitFor(() => expect(fakePlaidLink.opened).toHaveLength(server.linkTokensMade));
}

function linkTokenBodies(server: PlaidServer): unknown[] {
  return requestsTo(server, "/plaid/link-token", "post").map(bodyOfRequest);
}

describe("connecting a bank on the phone", () => {
  it("opens Plaid Link with a token made for this phone, showing the wait from the tap", async () => {
    const server = await show(startPlaidServer());
    let answer: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      answer = resolve;
    });
    const adapter = api.defaults.adapter;
    api.defaults.adapter = (async (config) => {
      if (config.url === "/plaid/link-token") await held;
      return (adapter as (c: typeof config) => Promise<unknown>)(config);
    }) as typeof api.defaults.adapter;

    await fireEvent.press(screen.getByRole("button", { name: MSG.connect }));
    expect(screen.getByRole("button", { name: MSG.connecting })).toBeDisabled();
    await act(async () => answer());

    await waitFor(() => expect(fakePlaidLink.opened).toEqual(["link-sandbox-1"]));
    expect(linkTokenBodies(server)).toEqual([{ item_id: null, platform: "ios" }]);
  });

  it("tells the server an Android phone is asking", async () => {
    Platform.OS = "android";
    const server = await show(startPlaidServer());
    await connectABank(server);
    expect(linkTokenBodies(server)).toEqual([{ item_id: null, platform: "android" }]);
  });

  it("starts one Link for two quick taps", async () => {
    const server = await show(startPlaidServer());
    const button = screen.getByRole("button", { name: MSG.connect });
    // Both taps land in the same frame, before the button can redraw as busy.
    await act(async () => {
      void fireEvent.press(button);
      void fireEvent.press(button);
    });
    await waitFor(() => expect(fakePlaidLink.opened).toHaveLength(1));
    expect(linkTokenBodies(server)).toHaveLength(1);
  });

  it("says nothing when the person leaves Link, and offers Connect again", async () => {
    const server = await show(startPlaidServer());
    await connectABank(server);
    await act(async () => leaveLink());
    expect(await screen.findByRole("button", { name: MSG.connect })).toBeEnabled();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText(MESSAGES.linkStopped)).toBeNull();
    expect(reportClientError).not.toHaveBeenCalled();
  });

  it.each(["ios", "android"] as const)("says nothing and reports nothing when %s Link closes with an empty error and no ERROR event before it", async (os) => {
    Platform.OS = os;
    const server = await show(startPlaidServer());
    await connectABank(server);
    await act(async () => emitLinkEvent("OPEN"));
    await act(async () => leaveLink());
    expect(await screen.findByRole("button", { name: MSG.connect })).toBeEnabled();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText(MESSAGES.linkStopped)).toBeNull();
    expect(screen.queryByText(MESSAGES.linkRefused)).toBeNull();
    expect(reportClientError).not.toHaveBeenCalled();
  });

  it("reports the code of an ERROR event, once, and says it, when Plaid's own error page closes with an empty error", async () => {
    const server = await show(startPlaidServer());
    await connectABank(server);
    await act(async () => emitLinkEvent("ERROR", { errorCode: "INSTITUTION_DOWN", errorType: "INSTITUTION_ERROR", errorMessage: "down" }));
    await act(async () => leaveLink());
    expect(await screen.findByText(MESSAGES.bankUnavailable)).toBeTruthy();
    expect(reportClientError).toHaveBeenCalledTimes(1);
    expect(reportClientError).toHaveBeenCalledWith({
      description: "Plaid Link exited with INSTITUTION_ERROR INSTITUTION_DOWN (request request-1, link session session-1)",
      code: "INSTITUTION_DOWN",
      tags: { provider: "plaid", operation: "plaid_link_exit" },
    });
    expect(screen.getByRole("button", { name: MSG.connect })).toBeEnabled();
  });

  it("renews once and reports once when an ERROR event for an expired token is followed by an empty exit, as on Android", async () => {
    const server = await show(startPlaidServer());
    await connectABank(server);
    await act(async () => emitLinkEvent("ERROR", { errorCode: "INVALID_LINK_TOKEN", errorType: "INVALID_INPUT" }));
    await act(async () => leaveLink());
    await waitFor(() => expect(fakePlaidLink.opened).toEqual(["link-sandbox-1", "link-sandbox-2"]));
    expect(linkTokenBodies(server)).toHaveLength(2);
    expect(reportClientError).toHaveBeenCalledTimes(1);
    expect(reportClientError).toHaveBeenCalledWith(expect.objectContaining({ code: "INVALID_LINK_TOKEN" }));
    expect(screen.queryByText(MESSAGES.linkRefused)).toBeNull();
  });

  it("does not remember an error code carried by an event that is not an ERROR event", async () => {
    const server = await show(startPlaidServer());
    await connectABank(server);
    await act(async () => emitLinkEvent("HANDOFF", { errorCode: "INSTITUTION_DOWN", errorType: "INSTITUTION_ERROR" }));
    await act(async () => leaveLink());
    expect(await screen.findByRole("button", { name: MSG.connect })).toBeEnabled();
    expect(screen.queryByText(MESSAGES.bankUnavailable)).toBeNull();
    expect(reportClientError).not.toHaveBeenCalled();
  });

  it("forgets an ERROR event when the next attempt starts", async () => {
    const server = await show(startPlaidServer());
    await connectABank(server);
    await act(async () => emitLinkEvent("ERROR", { errorCode: "INSTITUTION_DOWN", errorType: "INSTITUTION_ERROR" }));
    await act(async () => leaveLink());
    await screen.findByText(MESSAGES.bankUnavailable);
    jest.mocked(reportClientError).mockClear();
    await fireEvent.press(await screen.findByRole("button", { name: MSG.connect }));
    await waitFor(() => expect(fakePlaidLink.opened).toHaveLength(2));
    await act(async () => leaveLink());
    expect(reportClientError).not.toHaveBeenCalled();
  });

  it.each([
    ["an institution that's down", { errorCode: "INSTITUTION_DOWN", errorType: "INSTITUTION_ERROR" }, MESSAGES.bankUnavailable],
    ["a bank Plaid no longer supports, in Plaid's words", { errorCode: "INSTITUTION_NO_LONGER_SUPPORTED", errorType: "INSTITUTION_ERROR", displayMessage: "Plaid no longer supports this bank." }, "Plaid no longer supports this bank."],
    ["a refused sign-in", { errorCode: "ITEM_LOGIN_REQUIRED", errorType: "ITEM_ERROR" }, MESSAGES.signInRefused],
    ["a bank sign-in left unfinished", { errorCode: "INSUFFICIENT_CREDENTIALS", errorType: "ITEM_ERROR" }, MESSAGES.signInUnfinished],
    ["wrong credentials", { errorCode: "INVALID_CREDENTIALS", errorType: "ITEM_ERROR" }, MESSAGES.signInRefused],
    ["a locked sign-in", { errorCode: "ITEM_LOCKED", errorType: "ITEM_ERROR" }, MESSAGES.bankLocked],
    ["a bank with no accounts", { errorCode: "NO_ACCOUNTS", errorType: "ITEM_ERROR" }, MESSAGES.noAccounts],
    ["Plaid's rate limit", { errorCode: "RATE_LIMIT", errorType: "RATE_LIMIT_EXCEEDED" }, MESSAGES.tooManyTries],
    ["Plaid having trouble", { errorCode: "INTERNAL_SERVER_ERROR", errorType: "API_ERROR" }, MESSAGES.serviceTrouble],
    ["a code the app doesn't know, in Plaid's words", { errorCode: "SOMETHING_NEW", errorType: "INVALID_REQUEST", displayMessage: "Plaid says why." }, "Plaid says why."],
    ["a code the app doesn't know, with no words", { errorCode: "SOMETHING_NEW", errorType: "INVALID_REQUEST" }, MESSAGES.linkStopped],
  ])("reports %s with its code and says it plainly", async (_case, error, message) => {
    const server = await show(startPlaidServer());
    await connectABank(server);
    await act(async () => leaveLink(error));
    expect(await screen.findByText(message)).toBeTruthy();
    expect(reportClientError).toHaveBeenCalledTimes(1);
    expect(reportClientError).toHaveBeenCalledWith({
      description: `Plaid Link exited with ${error.errorType} ${error.errorCode} (request request-1, link session session-1)`,
      code: error.errorCode,
      tags: { provider: "plaid", operation: "plaid_link_exit" },
    });
    expect(screen.getByRole("button", { name: MSG.connect })).toBeEnabled();
    expect(linkTokenBodies(server)).toHaveLength(1);
  });

  it("asks once for a new token when Link says the token expired", async () => {
    const server = await show(startPlaidServer());
    await connectABank(server);
    await act(async () => leaveLink({ errorCode: "INVALID_LINK_TOKEN", errorType: "INVALID_INPUT" }));
    await waitFor(() => expect(fakePlaidLink.opened).toEqual(["link-sandbox-1", "link-sandbox-2"]));
    expect(screen.queryByText(MESSAGES.linkRefused)).toBeNull();
    expect(screen.getByRole("button", { name: MSG.connecting })).toBeDisabled();

    await act(async () => leaveLink({ errorCode: "INVALID_LINK_TOKEN", errorType: "INVALID_INPUT" }));
    expect(await screen.findByText(MESSAGES.linkRefused)).toBeTruthy();
    expect(linkTokenBodies(server)).toHaveLength(2);
    expect(reportClientError).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("button", { name: MSG.connect })).toBeEnabled();
  });

  it("takes Link's exit when it comes before Link has loaded, and shows nothing more", async () => {
    const server = await show(startPlaidServer());
    fakePlaidLink.hangNextCreate = true;
    await fireEvent.press(screen.getByRole("button", { name: MSG.connect }));
    await waitFor(() => expect(fakePlaidLink.sessions).toHaveLength(1));
    await act(async () => leaveLink({ errorCode: "ITEM_LOCKED", errorType: "ITEM_ERROR" }));
    expect(await screen.findByText(MESSAGES.bankLocked)).toBeTruthy();
    // Link loading after it has already exited doesn't show it.
    await act(async () => fakePlaidLink.finishLoading());
    expect(fakePlaidLink.opened).toEqual([]);
    expect(reportClientError).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: MSG.connect })).toBeEnabled();
    expect(linkTokenBodies(server)).toHaveLength(1);
  });

  it("gives up on a Link that never loads, says so, and ignores Link if it answers later", async () => {
    const server = await show(startPlaidServer());
    fakePlaidLink.hangNextCreate = true;
    await withFakeTimers(async () => {
      await fireEvent.press(screen.getByRole("button", { name: MSG.connect }));
      await waitFor(() => expect(fakePlaidLink.sessions).toHaveLength(1));
      expect(screen.getByRole("button", { name: MSG.connecting })).toBeDisabled();
      // waitFor moves fake time on a little while it polls, so this stops a second short of the limit.
      await act(async () => jest.advanceTimersByTime(PLAID_LINK_LOAD_TIMEOUT_MS - 1000));
      expect(screen.queryByText(MSG.startFailed)).toBeNull();
      await act(async () => jest.advanceTimersByTime(1000));
      expect(await screen.findByText(MSG.startFailed)).toBeTruthy();
      expect(screen.getByRole("button", { name: MSG.connect })).toBeEnabled();
      expect(reportClientError).toHaveBeenCalledTimes(1);
      expect(reportClientError).toHaveBeenCalledWith({
        description: "Plaid Link didn't load or answer in time",
        error: undefined,
        code: "plaid_link_load_timeout",
        tags: { provider: "plaid", operation: "plaid_link_open" },
      });

      await act(async () => leaveLink({ errorCode: "ITEM_LOCKED", errorType: "ITEM_ERROR" }));
      expect(screen.queryByText(MESSAGES.bankLocked)).toBeNull();
      expect(reportClientError).toHaveBeenCalledTimes(1);
      expect(fakePlaidLink.opened).toEqual([]);
      expect(linkTokenBodies(server)).toHaveLength(1);
    });
  });

  it("lets a Link that was still loading go when the screen closes, saying nothing later", async () => {
    const server = await show(startPlaidServer());
    fakePlaidLink.hangNextCreate = true;
    await withFakeTimers(async () => {
      await fireEvent.press(screen.getByRole("button", { name: MSG.connect }));
      await waitFor(() => expect(fakePlaidLink.sessions).toHaveLength(1));
      await act(async () => screen.unmount());
      await act(async () => jest.advanceTimersByTime(PLAID_LINK_LOAD_TIMEOUT_MS));
      expect(reportClientError).not.toHaveBeenCalled();
      expect(linkTokenBodies(server)).toHaveLength(1);
    });
  });

  it("reports a new bank that Link returned with no accounts, and says it didn't finish", async () => {
    const server = await show(startPlaidServer());
    await connectABank(server);
    await act(async () => finishLink(aLinkSuccess([])));
    expect(await screen.findByText(MSG.linkFailed)).toBeTruthy();
    expect(reportClientError).toHaveBeenCalledWith({
      description: "Plaid Link succeeded with no accounts",
      code: "plaid_link_no_accounts",
      tags: { provider: "plaid", operation: "plaid_link_open" },
    });
    expect(screen.queryByText(MSG.matchTitle)).toBeNull();
    expect(requestsTo(server, "/plaid/items", "post")).toHaveLength(0);
  });

  it("says when bank connections aren't set up on the server", async () => {
    const server = startPlaidServer();
    server.failNextLinkToken = { status: 503, detail: "Bank sync isn't set up on this server" };
    await show(server);
    await fireEvent.press(screen.getByRole("button", { name: MSG.connect }));
    expect(await screen.findByText(MSG.notConfigured)).toBeTruthy();
    expect(fakePlaidLink.sessions).toHaveLength(0);
    expect(screen.getByRole("button", { name: MSG.connect })).toBeEnabled();
  });

  it("says to wait, not to try again, when the server has refused too many Link tokens", async () => {
    const server = startPlaidServer();
    server.failNextLinkToken = { status: 429, detail: "Too many attempts" };
    await show(server);
    await fireEvent.press(screen.getByRole("button", { name: MSG.connect }));
    expect(await screen.findByText(MSG.tooManyAttempts)).toBeTruthy();
    expect(screen.queryByText(MSG.startFailed)).toBeNull();
    expect(fakePlaidLink.sessions).toHaveLength(0);
  });

  it("says a demo workspace can't connect a bank", async () => {
    const server = startPlaidServer();
    server.failNextLinkToken = { status: 403, detail: "This feature is not available for demo accounts" };
    await show(server);
    await fireEvent.press(screen.getByRole("button", { name: MSG.connect }));
    expect(await screen.findByText(FAILURE.demo)).toBeTruthy();
  });

  it("says Link couldn't start, and reports it, when Plaid's SDK can't build Link", async () => {
    const server = await show(startPlaidServer());
    fakePlaidLink.failNextCreate = new Error("LINK_SESSION_CREATE_ERROR");
    await fireEvent.press(screen.getByRole("button", { name: MSG.connect }));
    expect(await screen.findByText(MSG.startFailed)).toBeTruthy();
    expect(reportClientError).toHaveBeenCalledWith(expect.objectContaining({ code: "plaid_link_open_failed", tags: { provider: "plaid", operation: "plaid_link_open" } }));
    expect(screen.getByRole("button", { name: MSG.connect })).toBeEnabled();
    expect(linkTokenBodies(server)).toHaveLength(1);
  });

  it("asks what each bank account is, suggests the one with the same last digits, and saves the answers", async () => {
    const server = await show(startPlaidServer({ accounts: [checking] }));
    await connectABank(server);
    await act(async () => finishLink(aLinkSuccess(linkAccounts)));

    await screen.findByText(MSG.matchTitle);
    const rows = screen.getAllByTestId("plaid-match-row");
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText("Test Checking ··1111")).toBeTruthy();
    expect(within(rows[0]).getByRole("radio", { name: "Everyday Checking ··1111" })).toBeChecked();
    expect(within(rows[1]).getByRole("radio", { name: MSG.addAsNew })).toBeChecked();
    // An account already chosen for one bank account isn't offered for another.
    expect(within(rows[1]).queryByRole("radio", { name: "Everyday Checking ··1111" })).toBeNull();
    await fireEvent.press(within(rows[1]).getByRole("radio", { name: "Business" }));

    await fireEvent.press(screen.getByRole("button", { name: MSG.save }));
    expect(await screen.findByText(MSG.connected("Test Bank"))).toBeTruthy();
    expect(screen.queryByText(MSG.matchTitle)).toBeNull();
    expect(requestsTo(server, "/plaid/items", "post").map(bodyOfRequest)).toEqual([
      {
        public_token: "public-sandbox-1",
        institution_id: "ins_1",
        institution_name: "Test Bank",
        accounts: [
          { plaid_account_id: "pa1", financial_account_id: "a1", default_transaction_scope: "personal" },
          { plaid_account_id: "pa2", financial_account_id: null, default_transaction_scope: "business" },
        ],
      },
    ]);
    // The new bank and its accounts are read again.
    await waitFor(() => expect(requestsTo(server, "/plaid/items")).toHaveLength(2));
    expect(requestsTo(server, "/financial-accounts").length).toBeGreaterThanOrEqual(2);
    expect(await screen.findByText(MSG.accountCount(2))).toBeTruthy();
  });

  it("closes the sheet and says the bank wasn't saved when the server refuses an answer, since Link's token is spent", async () => {
    const server = await show(startPlaidServer({ accounts: [checking] }));
    server.failNextConnect = { status: 422, detail: "Everyday Checking is already synced from a bank" };
    await connectABank(server);
    await act(async () => finishLink(aLinkSuccess(linkAccounts)));
    await screen.findByText(MSG.matchTitle);
    const listsBefore = requestsTo(server, "/plaid/items").length;

    await fireEvent.press(screen.getByRole("button", { name: MSG.save }));
    expect(await screen.findByText(FAILURE.refused("Everyday Checking is already synced from a bank"))).toBeTruthy();
    expect(screen.getByText("The bank wasn't saved: Everyday Checking is already synced from a bank. Connect it again to choose differently.")).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(MSG.matchTitle)).toBeNull());
    expect(requestsTo(server, "/plaid/items", "post")).toHaveLength(1);
    // A bank that did connect would show: both lists are asked for again.
    await waitFor(() => expect(requestsTo(server, "/plaid/items").length).toBeGreaterThan(listsBefore));
    expect(screen.getByRole("button", { name: MSG.connect })).toBeEnabled();
  });

  it("never offers to save again with a spent token: the fake server, like the real one, refuses a second use", async () => {
    const server = await show(startPlaidServer({ accounts: [checking] }));
    server.spentPublicTokens.add("public-sandbox-1");
    await connectABank(server);
    await act(async () => finishLink(aLinkSuccess(linkAccounts)));
    await screen.findByText(MSG.matchTitle);
    await fireEvent.press(screen.getByRole("button", { name: MSG.save }));
    expect(await screen.findByText(FAILURE.notSaved)).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(MSG.matchTitle)).toBeNull());
  });

  it("says it couldn't tell, and shows the bank that did save, when the answer is lost", async () => {
    const server = await show(startPlaidServer({ accounts: [checking] }));
    server.loseNextConnectAnswer = true;
    await connectABank(server);
    await act(async () => finishLink(aLinkSuccess(linkAccounts)));
    await screen.findByText(MSG.matchTitle);
    await fireEvent.press(screen.getByRole("button", { name: MSG.save }));
    expect(await screen.findByText(FAILURE.unknownOutcome)).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(MSG.matchTitle)).toBeNull());
    expect(await screen.findByText("Test Bank")).toBeTruthy();
  });

  it("closes without a word when the save is cancelled, so its spent token is never sent again", async () => {
    const server = await show(startPlaidServer({ accounts: [checking] }));
    server.cancelNextConnectAnswer = true;
    await connectABank(server);
    await act(async () => finishLink(aLinkSuccess(linkAccounts)));
    await screen.findByText(MSG.matchTitle);
    await fireEvent.press(screen.getByRole("button", { name: MSG.save }));
    await waitFor(() => expect(screen.queryByText(MSG.matchTitle)).toBeNull());
    for (const words of [FAILURE.unknownOutcome, FAILURE.notSaved, MSG.connected("Test Bank")]) {
      expect(screen.queryByText(words)).toBeNull();
    }
  });

  it("says a viewer's save was refused, without asking to connect again", async () => {
    const server = await show(startPlaidServer({ accounts: [checking] }));
    server.failNextConnect = { status: 403, detail: "Viewers can't change this workspace" };
    await connectABank(server);
    await act(async () => finishLink(aLinkSuccess(linkAccounts)));
    await screen.findByText(MSG.matchTitle);
    await fireEvent.press(screen.getByRole("button", { name: MSG.save }));
    expect(await screen.findByText(FAILURE.notAllowed)).toBeTruthy();
  });

  it("waits for the accounts before saving, with a retry, when they didn't load", async () => {
    const server = startPlaidServer({ accounts: [checking] });
    const adapter = api.defaults.adapter as (c: unknown) => Promise<unknown>;
    let failAccounts = true;
    api.defaults.adapter = (async (config: { url?: string }) => {
      if (config.url === "/financial-accounts" && failAccounts) {
        return Promise.reject(Object.assign(new Error("500"), { config, response: { status: 500, data: { detail: "x" }, headers: {}, config, statusText: "" }, isAxiosError: true }));
      }
      return adapter(config);
    }) as typeof api.defaults.adapter;
    await show(server);
    await connectABank(server);
    await act(async () => finishLink(aLinkSuccess(linkAccounts)));
    await screen.findByText(MSG.matchTitle);

    expect(screen.getByText(MESSAGES.matchAccountsFailed)).toBeTruthy();
    expect(screen.getByRole("button", { name: MSG.save })).toBeDisabled();
    failAccounts = false;
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.matchAccountsRetry }));
    await waitFor(() => expect(screen.queryByText(MESSAGES.matchAccountsFailed)).toBeNull());
    expect(screen.getByRole("button", { name: MSG.save })).toBeEnabled();
    expect(within(screen.getAllByTestId("plaid-match-row")[0]).getByRole("radio", { name: "Everyday Checking ··1111" })).toBeChecked();
  });

  it("asks before dropping the bank Link just connected", async () => {
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const server = await show(startPlaidServer({ accounts: [checking] }));
    await connectABank(server);
    await act(async () => finishLink(aLinkSuccess(linkAccounts)));
    await screen.findByText(MSG.matchTitle);

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.cancel }));
    expect(alertSpy).toHaveBeenLastCalledWith(LEAVE_MATCH_COPY.discardTitle, LEAVE_MATCH_COPY.discardBody, expect.any(Array), expect.anything());
    await pressAlertButton(alertSpy, LEAVE_MATCH_COPY.keepEditing);
    expect(screen.getByText(MSG.matchTitle)).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.cancel }));
    await pressAlertButton(alertSpy, LEAVE_MATCH_COPY.discard);
    await waitFor(() => expect(screen.queryByText(MSG.matchTitle)).toBeNull());
    expect(requestsTo(server, "/plaid/items", "post")).toHaveLength(0);
  });
});

describe("reconnecting a bank on the phone", () => {
  const needsSignIn = aPlaidItem({ id: "p1", institution_name: "Test Bank", status: "login_required", error_code: "ITEM_LOGIN_REQUIRED" });

  it("opens Link on that connection and tells the server it's back", async () => {
    const server = await show(startPlaidServer({ items: [needsSignIn] }));
    expect(screen.getByTestId("connected-bank-status")).toHaveTextContent(MSG.needsSignIn);
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.reconnectLabel("Test Bank") }));
    await waitFor(() => expect(fakePlaidLink.opened).toEqual(["link-sandbox-1"]));
    expect(linkTokenBodies(server)).toEqual([{ item_id: "p1", platform: "ios" }]);
    // Connect waits while Link is open for the reconnect.
    expect(screen.getByRole("button", { name: MSG.connect })).toBeDisabled();

    await act(async () => finishLink(aLinkSuccess([])));
    expect(await screen.findByText(MSG.reconnected)).toBeTruthy();
    expect(requestsTo(server, "/plaid/items/p1/reconnected", "post")).toHaveLength(1);
    expect(screen.queryByText(MSG.matchTitle)).toBeNull();
    await waitFor(() => expect(screen.queryByRole("button", { name: MESSAGES.reconnectLabel("Test Bank") })).toBeNull());
  });

  it("says when the server didn't take the reconnect", async () => {
    const server = startPlaidServer({ items: [needsSignIn] });
    server.failReconnected = { status: 500, detail: "nope" };
    await show(server);
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.reconnectLabel("Test Bank") }));
    await waitFor(() => expect(fakePlaidLink.opened).toHaveLength(1));
    await act(async () => finishLink(aLinkSuccess([])));
    expect(await screen.findByText(MSG.reconnectFailed)).toBeTruthy();
  });

  it("says to wait, not to try again, when the server has refused too many reconnects", async () => {
    const server = startPlaidServer({ items: [needsSignIn] });
    server.failReconnected = { status: 429, detail: "Too many attempts" };
    await show(server);
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.reconnectLabel("Test Bank") }));
    await waitFor(() => expect(fakePlaidLink.opened).toHaveLength(1));
    await act(async () => finishLink(aLinkSuccess([])));
    expect(await screen.findByText(MSG.tooManyAttempts)).toBeTruthy();
    expect(screen.queryByText(MSG.reconnectFailed)).toBeNull();
  });

  it("reloads the list when the connection is gone", async () => {
    const server = startPlaidServer({ items: [needsSignIn] });
    server.failNextLinkToken = { status: 404, detail: "Bank connection not found" };
    await show(server);
    server.items = [];
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.reconnectLabel("Test Bank") }));
    expect(await screen.findByText(MESSAGES.connectionGone)).toBeTruthy();
    await waitFor(() => expect(requestsTo(server, "/plaid/items")).toHaveLength(2));
    await waitFor(() => expect(screen.queryByRole("button", { name: MESSAGES.reconnectLabel("Test Bank") })).toBeNull());
  });

  it("starts one Link when Connect and Reconnect are tapped in the same frame", async () => {
    const server = await show(startPlaidServer({ items: [needsSignIn] }));
    const connect = screen.getByRole("button", { name: MSG.connect });
    const reconnect = screen.getByRole("button", { name: MESSAGES.reconnectLabel("Test Bank") });
    await act(async () => {
      void fireEvent.press(reconnect);
      void fireEvent.press(connect);
    });
    await waitFor(() => expect(fakePlaidLink.opened).toHaveLength(1));
    expect(linkTokenBodies(server)).toEqual([{ item_id: "p1", platform: "ios" }]);
  });

  it("offers no Reconnect for a working connection", async () => {
    await show(startPlaidServer({ items: [aPlaidItem({ last_synced_at: "2026-12-20T15:04:00Z" })] }));
    expect(screen.getByText(MSG.accountCount(2))).toBeTruthy();
    expect(screen.queryByRole("button", { name: MESSAGES.reconnectLabel("Test Bank") })).toBeNull();
  });
});

describe("who can connect a bank", () => {
  it("offers a viewer neither Connect nor Reconnect, but shows the banks", async () => {
    await show(startPlaidServer({ role: "viewer", items: [aPlaidItem({ status: "login_required" })], accounts: [] }));
    expect(await screen.findByText("Test Bank")).toBeTruthy();
    expect(screen.queryByRole("button", { name: MSG.connect })).toBeNull();
    expect(screen.queryByRole("button", { name: MESSAGES.reconnectLabel("Test Bank") })).toBeNull();
    expect(await screen.findByText(FINANCIAL_ACCOUNT_MESSAGES.noneBody)).toBeTruthy();
  });

  it("points an owner with no accounts at Connect", async () => {
    await show(startPlaidServer());
    expect(await screen.findByText(FINANCIAL_ACCOUNT_MESSAGES.noneBodyWriter)).toBeTruthy();
    expect(screen.getByText(MESSAGES.connectHint)).toBeTruthy();
  });
});

describe("loading the connected banks", () => {
  it("shows rows shaped like a bank's until the list arrives", async () => {
    const server = startPlaidServer({ items: [aPlaidItem()] });
    const adapter = api.defaults.adapter as (config: unknown) => Promise<unknown>;
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    api.defaults.adapter = (async (config) => {
      if (config.url === "/plaid/items") await held;
      return adapter(config);
    }) as typeof api.defaults.adapter;
    await renderScreen(<FinancialAccountsScreen />);
    expect(await screen.findAllByTestId("connected-banks-skeleton-row")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: MSG.connect })).toBeNull();
    await act(async () => release());
    expect(await screen.findByText("Test Bank")).toBeTruthy();
    expect(screen.queryByTestId("connected-banks-skeleton")).toBeNull();
    expect(server.requests.length).toBeGreaterThan(0);
  });

  it("says it couldn't load them, tries again on request, and still offers Connect", async () => {
    const server = startPlaidServer({ items: [aPlaidItem()] });
    const adapter = api.defaults.adapter as (config: { url?: string }) => Promise<unknown>;
    let failing = true;
    api.defaults.adapter = (async (config) => {
      if (config.url === "/plaid/items" && failing) {
        return Promise.reject(Object.assign(new Error("500"), { config, response: { status: 500, data: { detail: "nope" }, headers: {}, config }, isAxiosError: true }));
      }
      return adapter(config);
    }) as typeof api.defaults.adapter;
    await renderScreen(<FinancialAccountsScreen />);
    expect(await screen.findByText(MESSAGES.loadFailed)).toBeTruthy();
    expect(await screen.findByRole("button", { name: MSG.connect })).toBeEnabled();
    failing = false;
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.tryAgain }));
    expect(await screen.findByText("Test Bank")).toBeTruthy();
    expect(screen.queryByText(MESSAGES.loadFailed)).toBeNull();
    expect(server.requests.length).toBeGreaterThan(0);
  });
});
