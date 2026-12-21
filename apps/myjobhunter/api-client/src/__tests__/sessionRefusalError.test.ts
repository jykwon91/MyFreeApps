import { describe, expect, it } from "vitest";
import { AI_REFUSAL_CODES } from "../constants/aiRefusalCodes";
import { rateLimitedMessage } from "../utils/rateLimitedMessage";
import { isHeldBackAnswer } from "../utils/isHeldBackAnswer";
import { repeatableWriteFailure } from "../utils/repeatableWriteFailure";
import { sessionRefusalError } from "../utils/sessionRefusalError";

describe("sessionRefusalError", () => {
  it("is null for a full answer", () => {
    expect(sessionRefusalError({ ai_refusal: null })).toBeNull();
    expect(sessionRefusalError(undefined)).toBeNull();
  });

  it.each(AI_REFUSAL_CODES)("is worded as the refusal %s, never as a lost answer", (code) => {
    const error = sessionRefusalError({ ai_refusal: { code, reason: `Because ${code}.`, retry_after_seconds: 60 } });
    const message = repeatableWriteFailure(error, (refusal) => rateLimitedMessage(refusal, "resumeRefinement") ?? "other");
    expect(message).toBe(`Because ${code}.`);
  });

  it("is told apart from a refused request", () => {
    const held = sessionRefusalError({ ai_refusal: { code: "ai_disabled", reason: "Off.", retry_after_seconds: 0 } });
    expect(isHeldBackAnswer(held)).toBe(true);
    expect(isHeldBackAnswer({ status: 429, data: { detail: { code: "ai_disabled", reason: "Off." } } })).toBe(false);
    expect(isHeldBackAnswer({ status: "FETCH_ERROR" })).toBe(false);
  });
});
