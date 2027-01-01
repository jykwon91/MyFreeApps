import { DEMO_WORKSPACE_REFUSED } from "@mybookkeeper/api-client/constants/demoRefusal";
import { PLAID_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/plaidMessages";
import { BANK_CONNECTION_MESSAGES as MESSAGES } from "../src/constants/bankConnections";
import { financialAccountWriteFailure } from "../src/features/financialAccounts/financialAccountWriteFailure";
import { plaidDisconnectFailure } from "../src/utils/plaidDisconnectFailure";
import { plaidSyncFailure } from "../src/utils/plaidSyncFailure";

function httpError(status: number, detail?: string): unknown {
  return { status, data: detail === undefined ? undefined : { detail } };
}
const lostAnswer = { status: undefined, error: "Network Error" };

describe("plaidSyncFailure", () => {
  it.each([
    [409, MSG.needsSignIn, false],
    [429, MSG.tooManyAttempts, false],
    [404, MESSAGES.connectionGone, true],
    [403, MESSAGES.syncViewOnly, false],
    [500, MSG.syncFailed, false],
  ])("words a %s", (status, message, isGone) => {
    expect(plaidSyncFailure(httpError(status, "x"))).toEqual({ message, isGone });
  });

  it("words the demo refusal as such", () => {
    expect(plaidSyncFailure(httpError(403, "This feature is not available for demo accounts")).message).toBe(DEMO_WORKSPACE_REFUSED);
  });

  it("calls a lost answer a failed sync, which is safe to send again", () => {
    expect(plaidSyncFailure(lostAnswer)).toEqual({ message: MSG.syncFailed, isGone: false });
  });
});

describe("plaidDisconnectFailure", () => {
  it("treats a connection that is already gone as done", () => {
    expect(plaidDisconnectFailure(httpError(404, "x"))).toEqual({ message: MESSAGES.alreadyDisconnected, isGone: true });
  });

  it("doesn't say the bank still has access when the answer was lost", () => {
    const { message, isGone } = plaidDisconnectFailure(lostAnswer);
    expect(message).toContain("not sure that bank was disconnected");
    expect(message).not.toBe(MSG.disconnectFailed);
    expect(isGone).toBe(false);
  });

  it("does the same for a 5xx with no reason, which can come after the disconnect", () => {
    expect(plaidDisconnectFailure(httpError(502)).message).toContain("not sure that bank was disconnected");
  });

  it.each([
    [403, MESSAGES.disconnectViewOnly],
    [429, MSG.tooManyAttempts],
    [500, MSG.disconnectFailed],
  ])("words a %s", (status, message) => {
    expect(plaidDisconnectFailure(httpError(status, "x")).message).toBe(message);
  });
});

describe("financialAccountWriteFailure", () => {
  it("shows the server's own reason for a refused value, and only then", () => {
    expect(financialAccountWriteFailure(httpError(422, "Use dollars and cents."), "update")).toBe("Use dollars and cents.");
    expect(financialAccountWriteFailure(httpError(500, "traceback"), "update")).not.toContain("traceback");
  });

  it("warns that a create may have saved when no answer came, and says retrying is safe for a change", () => {
    expect(financialAccountWriteFailure(lostAnswer, "create")).toContain("Check your accounts");
    expect(financialAccountWriteFailure(lostAnswer, "update")).toContain("Trying again is safe");
  });

  it("shows the server's reason when a mortgage is already linked to another account", () => {
    const reason = "That mortgage is already linked to another account.";
    expect(financialAccountWriteFailure(httpError(422, reason), "create")).toBe(reason);
    expect(financialAccountWriteFailure(httpError(422, reason), "update")).toBe(reason);
  });

  it.each([
    ["its mortgage is linked to another account", "That mortgage is already linked to another account."],
    ["its mortgage was deleted", "mortgage_id does not name a mortgage"],
  ])("says a restore was refused for a mortgage it can't link when %s, without claiming either cause", (_cause, detail) => {
    const message = financialAccountWriteFailure(httpError(409, detail), "restore");
    expect(message).toContain("its mortgage is no longer available to link");
    expect(message).not.toContain("in progress");
  });

  it("gives a clash on create or change no clash wording, since the server never sends one", () => {
    expect(financialAccountWriteFailure(httpError(409, "x"), "create")).not.toContain("clashes");
    expect(financialAccountWriteFailure(httpError(409, "x"), "update")).toBe("I couldn't save that. Want to try again?");
  });

  it("says a delete of an account already deleted is already done", () => {
    expect(financialAccountWriteFailure(httpError(404, "x"), "delete")).toBe("That account was already deleted.");
  });
});
