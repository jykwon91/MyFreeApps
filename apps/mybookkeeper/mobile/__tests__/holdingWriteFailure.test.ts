import { HOLDINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/holdingsMessages";
import { HOLDING_WRITE_MESSAGES as MESSAGES } from "../src/constants/investments";
import { holdingRemovalFailure, holdingRemovalRefusal, holdingWriteFailure } from "../src/features/investments/holdingWriteFailure";

// The shape the shared base query rejects with: a status and the body, or neither when no answer came back.
const answered = (status: number, detail?: unknown) => ({ status, data: detail === undefined ? "Internal Server Error" : { detail } });
const noAnswer = { message: "Network Error" };

describe("holdingWriteFailure", () => {
  it("says a lost answer to an add may have gone through, and to check before trying again", () => {
    expect(holdingWriteFailure(noAnswer, "add")).toBe(MESSAGES.addUnsure);
    expect(holdingWriteFailure(answered(502), "add")).toBe(MESSAGES.addUnsure);
  });

  it("says a lost answer to a change is safe to try again, since sending a change twice does no harm", () => {
    expect(holdingWriteFailure(noAnswer, "change")).toBe(MESSAGES.saveUnsure);
    expect(MESSAGES.saveUnsure).toContain("Trying again is safe");
  });

  it("tells a refusal apart from a failure, and never says to try again when it would be refused again", () => {
    expect(holdingWriteFailure(answered(403, "nope"), "add")).toBe(MESSAGES.viewOnly);
    expect(holdingWriteFailure(answered(403, "This feature is not available for demo accounts"), "add")).toBe(MESSAGES.demo);
    expect(holdingWriteFailure(answered(404, "x"), "change")).toBe(MESSAGES.gone);
    expect(holdingWriteFailure(answered(409, "x"), "add")).toBe(MSG.duplicate);
    expect(holdingWriteFailure(answered(422, "Give the holding a ticker or a name"), "add")).toBe("Give the holding a ticker or a name");
  });

  it("says nothing of the server's own words for any other refusal, or a 5xx the app chose to send", () => {
    expect(holdingWriteFailure(answered(400, "developer string"), "add")).toBe(MESSAGES.other);
    expect(holdingWriteFailure(answered(503, "developer string"), "change")).toBe(MESSAGES.other);
  });
});

describe("holdingRemovalRefusal", () => {
  it("gives the server's reason for a refusal, and nothing for a failure that may work when tried again", () => {
    expect(holdingRemovalRefusal(answered(403, "x"))).toBe(MESSAGES.viewOnly);
    expect(holdingRemovalRefusal(answered(422, "This account's holdings come from the bank"))).toBe("This account's holdings come from the bank");
    expect(holdingRemovalRefusal(answered(500))).toBeNull();
    expect(holdingRemovalRefusal(answered(404, "x"))).toBeNull();
    expect(holdingRemovalRefusal(noAnswer)).toBeNull();
  });
});

describe("holdingRemovalFailure", () => {
  it("says a lost answer may have removed it and that trying again is safe, since a second removal finds it gone", () => {
    expect(holdingRemovalFailure(noAnswer)).toBe(MESSAGES.removeUnsure);
    expect(holdingRemovalFailure(answered(502))).toBe(MESSAGES.removeUnsure);
    expect(MESSAGES.removeUnsure).toContain("Trying again is safe");
  });

  it("gives a refusal's reason, and no advice to try again for any other answer the server chose to give", () => {
    expect(holdingRemovalFailure(answered(403, "x"))).toBe(MESSAGES.viewOnly);
    expect(holdingRemovalFailure(answered(422, "Holdings from the bank can't be removed"))).toBe("Holdings from the bank can't be removed");
    expect(holdingRemovalFailure(answered(409, "x"))).toBe(MESSAGES.removeFailed);
    expect(MESSAGES.removeFailed.toLowerCase()).not.toContain("try again");
  });
});
