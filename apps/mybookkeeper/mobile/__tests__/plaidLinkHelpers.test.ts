import type { LinkError, LinkSuccess } from "react-native-plaid-link-sdk";
import { BANK_CONNECTION_MESSAGES as MESSAGES } from "../src/constants/bankConnections";
import { plaidExitMessage } from "../src/utils/plaidExitMessage";
import { toPlaidPendingConnection } from "../src/utils/toPlaidPendingConnection";

function anError(errorCode: string, errorType: string, displayMessage?: string): LinkError {
  return { errorCode, errorType, errorMessage: "", displayMessage } as unknown as LinkError;
}

describe("plaidExitMessage", () => {
  it.each([
    ["INVALID_LINK_TOKEN", "INVALID_INPUT", MESSAGES.linkRefused],
    ["ITEM_LOCKED", "ITEM_ERROR", MESSAGES.bankLocked],
    ["NO_ACCOUNTS", "ITEM_ERROR", MESSAGES.noAccounts],
    ["INVALID_MFA", "ITEM_ERROR", MESSAGES.signInRefused],
    ["INSUFFICIENT_CREDENTIALS", "ITEM_ERROR", MESSAGES.signInUnfinished],
    ["INSTITUTION_NOT_RESPONDING", "INSTITUTION_ERROR", MESSAGES.bankUnavailable],
    ["INSTITUTION_DOWN", "INSTITUTION_ERROR", MESSAGES.bankUnavailable],
    ["INSTITUTION_NOT_AVAILABLE", "INSTITUTION_ERROR", MESSAGES.bankUnavailable],
    ["INSTITUTION_NO_LONGER_SUPPORTED", "INSTITUTION_ERROR", "Plaid's words"],
    ["TRANSACTIONS_LIMIT", "RATE_LIMIT_EXCEEDED", MESSAGES.tooManyTries],
    ["PLANNED_MAINTENANCE", "API_ERROR", MESSAGES.serviceTrouble],
  ])("words %s (%s) on its own", (code, type, message) => {
    expect(plaidExitMessage(anError(code, type, "Plaid's words"))).toBe(message);
  });

  it("uses Plaid's own words for a code it doesn't know, and a plain sentence when there are none", () => {
    expect(plaidExitMessage(anError("NEW_CODE", "INVALID_REQUEST", "  Plaid's words  "))).toBe("Plaid's words");
    expect(plaidExitMessage(anError("NEW_CODE", "INVALID_REQUEST", "   "))).toBe(MESSAGES.linkStopped);
    expect(plaidExitMessage(anError("NEW_CODE", "INVALID_REQUEST"))).toBe(MESSAGES.linkStopped);
  });

  it("says the connection didn't finish for an error with no code and no type, as Android's Link sends on leaving", () => {
    const empty = { errorCode: undefined, errorType: undefined, errorMessage: "" } as unknown as LinkError;
    expect(plaidExitMessage(empty)).toBe(MESSAGES.linkStopped);
  });
});

describe("toPlaidPendingConnection", () => {
  it("keeps what Link returned, with none for the empty strings the native side sends", () => {
    const success = {
      publicToken: "public-sandbox-1",
      metadata: {
        institution: { id: "", name: "" },
        linkSessionId: "session-1",
        accounts: [
          { id: "pa1", name: "Test Checking", mask: "1111", type: "depository", subtype: "checking" },
          { id: "pa2", mask: "", type: "other", subtype: "" },
        ],
      },
    } as unknown as LinkSuccess;
    expect(toPlaidPendingConnection(success)).toEqual({
      publicToken: "public-sandbox-1",
      institutionId: null,
      institutionName: null,
      accounts: [
        { id: "pa1", name: "Test Checking", mask: "1111", type: "depository", subtype: "checking" },
        { id: "pa2", name: "", mask: null, type: "other", subtype: null },
      ],
    });
  });
});
