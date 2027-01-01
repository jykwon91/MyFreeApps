import { describe, expect, it } from "vitest";
import { forbiddenMessage } from "../utils/forbiddenMessage";

const WORDING = { demo: "demo words", viewOnly: "view-only words" };
const DEMO_DETAIL = "This feature is not available for demo accounts";

function refusal(detail: string): unknown {
  return { status: 403, data: { detail } };
}

describe("forbiddenMessage", () => {
  it("says the demo wording for the demo workspace's refusal", () => {
    expect(forbiddenMessage(refusal(DEMO_DETAIL), WORDING)).toBe("demo words");
  });

  it("says the view-only wording for any other 403", () => {
    expect(forbiddenMessage(refusal("Insufficient permissions"), WORDING)).toBe("view-only words");
    expect(forbiddenMessage(new Error("x"), WORDING)).toBe("view-only words");
  });
});
