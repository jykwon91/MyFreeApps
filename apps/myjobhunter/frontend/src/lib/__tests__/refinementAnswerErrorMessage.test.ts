import { AI_REFUSAL_CODES } from "@myjobhunter/api-client/constants/aiRefusalCodes";
import { sessionRefusalError } from "@myjobhunter/api-client/utils/sessionRefusalError";
import { describe, expect, it } from "vitest";
import { refinementAnswerErrorMessage } from "../refinementAnswerErrorMessage";

describe("refinementAnswerErrorMessage", () => {
  it.each(AI_REFUSAL_CODES)("says the reason for a held-back answer (%s), not that the answer was lost", (code) => {
    const error = sessionRefusalError({ ai_refusal: { code, reason: `Because ${code}.`, retry_after_seconds: 60 } });
    expect(refinementAnswerErrorMessage(error)).toBe(`Because ${code}.`);
  });

  it("still says a lost answer may have gone through", () => {
    expect(refinementAnswerErrorMessage({ status: "FETCH_ERROR" })).toMatch(/not sure that went through/);
  });
});
