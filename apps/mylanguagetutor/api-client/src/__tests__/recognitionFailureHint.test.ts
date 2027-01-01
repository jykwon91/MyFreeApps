import { describe, expect, it } from "vitest";
import { VOICE_COPY } from "../constants/voiceCopy";
import { recognitionFailureHint } from "../utils/recognitionFailureHint";

describe("recognitionFailureHint", () => {
  it("says an unanswered permission question wasn't answered, with its own copy apart from a refusal", () => {
    expect(recognitionFailureHint("unanswered")).toBe(VOICE_COPY.permissionUnanswered);
    expect(VOICE_COPY.permissionUnanswered).not.toContain(VOICE_COPY.micBlocked);
  });

  it("leaves a refusal to its own screen", () => {
    expect(recognitionFailureHint("denied")).toBeNull();
  });
});
