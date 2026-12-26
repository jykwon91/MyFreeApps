import { describe, expect, it } from "vitest";
import { PLAID_CONNECT_FAILURE_MESSAGES as FAILURE } from "../constants/plaidConnectFailure";
import { PLAID_MESSAGES as MSG } from "../constants/plaidMessages";
import { plaidConnectFailure } from "../utils/plaidConnectFailure";

describe("plaidConnectFailure", () => {
  it("never says to try the same save again", () => {
    expect(plaidConnectFailure({ status: 422, data: { detail: "Everyday Checking is already synced from a bank" } })).toBe(
      "The bank wasn't saved: Everyday Checking is already synced from a bank. Connect it again to choose differently.",
    );
    expect(plaidConnectFailure({ status: 422, data: { detail: "An account to link was not found." } })).toBe(
      "The bank wasn't saved: An account to link was not found. Connect it again to choose differently.",
    );
    expect(plaidConnectFailure({ status: 502, data: { detail: "The bank connection service didn't answer. Try again in a minute." } })).toBe(FAILURE.notSaved);
    expect(plaidConnectFailure({ status: 500 })).toBe(FAILURE.notSaved);
  });

  it("can't tell whether a save with no answer landed", () => {
    expect(plaidConnectFailure({ status: "FETCH_ERROR", error: "Network Error" })).toBe(FAILURE.unknownOutcome);
    expect(plaidConnectFailure(new Error("offline"))).toBe(FAILURE.unknownOutcome);
  });

  it("tells the person to wait, not to repeat the save at once, when too many attempts were made", () => {
    expect(plaidConnectFailure({ status: 429, data: { detail: "Too many attempts" } })).toBe(FAILURE.rateLimited);
    expect(FAILURE.rateLimited).not.toBe(FAILURE.notSaved);
  });

  it("names a refusal no new connection can get past", () => {
    expect(plaidConnectFailure({ status: 503, data: { detail: "Bank sync isn't set up on this server" } })).toBe(MSG.notConfigured);
    expect(plaidConnectFailure({ status: 403, data: { detail: "This feature is not available for demo accounts" } })).toBe(FAILURE.demo);
    expect(plaidConnectFailure({ status: 403, data: { detail: "Viewers can't change this workspace" } })).toBe(FAILURE.notAllowed);
  });
});
