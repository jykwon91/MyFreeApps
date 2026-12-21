import { describe, expect, it } from "vitest";
import { SUGGESTION_MAX_LENGTH } from "../wow/data/featureRequests/suggestCopy";
import { SUGGEST_UI } from "../wow/data/featureRequests/suggestUiCopy";
import {
  isRateLimited,
  isWaitingForHumanCheck,
  secondsUntilUnblocked,
  suggestionCounterLabel,
} from "../wow/lib/featureRequests/suggestForm";
import {
  meTooAccessibleLabel,
  meTooLabel,
  operatorNoteLead,
  showsFeasibilityNote,
  storyHasDetails,
} from "../wow/lib/featureRequests/storyCardText";
import type { TurnstileTokenState } from "../wow/types/turnstileTokenState";

const check = (patch: Partial<TurnstileTokenState>): TurnstileTokenState => ({
  needsToken: true,
  token: "",
  resetKey: 0,
  expired: false,
  onVerify: () => undefined,
  onExpire: () => undefined,
  reset: () => undefined,
  ...patch,
});

describe("the suggest form's checks", () => {
  it("waits on the human check only while one is needed, has no token yet and nothing is sending", () => {
    expect(isWaitingForHumanCheck(check({}), false)).toBe(true);
    expect(isWaitingForHumanCheck(check({ token: "t" }), false)).toBe(false);
    expect(isWaitingForHumanCheck(check({ needsToken: false }), false)).toBe(false);
    expect(isWaitingForHumanCheck(check({}), true)).toBe(false);
  });

  it("is rate limited until the time the server gave, and not at all when it gave none", () => {
    expect(isRateLimited(null, 1_000)).toBe(false);
    expect(isRateLimited(2_000, 1_000)).toBe(true);
    expect(isRateLimited(1_000, 1_000)).toBe(false);
  });

  it("counts whole seconds up to the end of the limit", () => {
    expect(secondsUntilUnblocked(null, 0)).toBeNull();
    expect(secondsUntilUnblocked(2_500, 1_000)).toBe(2);
  });

  it("writes the count as used / limit, for the idea box unless another limit is named", () => {
    expect(suggestionCounterLabel(0)).toBe(`0 / ${SUGGESTION_MAX_LENGTH}`);
    expect(suggestionCounterLabel(12, 500)).toBe("12 / 500");
  });
});

describe("a story card's words", () => {
  it("has details to fold when it has criteria or follow-ups", () => {
    expect(storyHasDetails({ acceptance_criteria: [], follow_ups: [] })).toBe(false);
    expect(storyHasDetails({ acceptance_criteria: ["a"], follow_ups: [] })).toBe(true);
    expect(storyHasDetails({ acceptance_criteria: [], follow_ups: ["b"] })).toBe(true);
  });

  it("explains a story that can't be built as asked, only when it has a note", () => {
    expect(showsFeasibilityNote({ feasibility: "feasible", feasibility_note: "x" })).toBe(false);
    expect(showsFeasibilityNote({ feasibility: "needs_data", feasibility_note: null })).toBe(false);
    expect(showsFeasibilityNote({ feasibility: "not_possible", feasibility_note: "x" })).toBe(true);
  });

  it("leads the operator's note with why not for a story that won't be built", () => {
    expect(operatorNoteLead("not_planned")).toBe(SUGGEST_UI.noteWhy);
    expect(operatorNoteLead("open")).toBe(SUGGEST_UI.note);
  });

  it("words Me too for the eye and for a screen reader", () => {
    expect(meTooLabel(false)).toBe("Me too");
    expect(meTooLabel(true)).toBe("You asked too");
    expect(meTooAccessibleLabel("Alchemy route", 1)).toBe("Me too, 1 player asked, Alchemy route");
  });
});
