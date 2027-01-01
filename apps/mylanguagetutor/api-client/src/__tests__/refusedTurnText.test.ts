import { describe, expect, it } from "vitest";
import { refusedTurnText } from "../utils/refusedTurnText";
import type { TurnFailure } from "../types/session/turn-failure";

const failure = (overrides: Partial<TurnFailure>): TurnFailure => ({
  code: "rate_limited",
  text: "Hola",
  retryable: true,
  entryKey: null,
  ...overrides,
});

describe("refusedTurnText", () => {
  it("returns the words of a turn that failed before it had a transcript entry", () => {
    expect(refusedTurnText(failure({}))).toBe("Hola");
  });

  it("returns nothing when the words are already shown in the transcript", () => {
    expect(refusedTurnText(failure({ entryKey: "k1" }))).toBeUndefined();
  });

  it("returns nothing without a failure", () => {
    expect(refusedTurnText(null)).toBeUndefined();
  });
});
