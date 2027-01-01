import { SAVINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/savingsMessages";
import { SAVINGS_SCREEN_MESSAGES as MESSAGES, SAVINGS_WRITE_MESSAGES as WRITE_MESSAGES } from "../src/constants/savings";
import { savingsFinishedWords } from "../src/features/savings/savingsFinishedWords";
import { spokenSavingsRange } from "../src/features/savings/savingsSpeech";
import { savingsWriteFailure } from "../src/features/savings/savingsWriteFailure";

function failure(status: number | undefined, detail?: string): unknown {
  if (status === undefined) return { error: "Network Error" };
  return { status, data: detail === undefined ? "Internal Server Error" : { detail } };
}

const WORDING = { unsure: "unsure", fallback: "fallback", gone: "gone" };

describe("spokenSavingsRange", () => {
  it("says one figure for a single amount, rounded to whole dollars as it is shown", () => {
    expect(spokenSavingsRange(12_000, 12_000)).toBe("120 dollars a year");
    expect(spokenSavingsRange(12_049, 12_049)).toBe("120 dollars a year");
    expect(spokenSavingsRange(100, 100)).toBe("1 dollar a year");
  });

  it("says both ends of a range, and a zero and a large figure whole", () => {
    expect(spokenSavingsRange(12_000, 30_000)).toBe("between 120 dollars and 300 dollars a year");
    expect(spokenSavingsRange(0, 0)).toBe("0 dollars a year");
    expect(spokenSavingsRange(99_999_900, 100_000_000)).toBe("between 999,999 dollars and 1,000,000 dollars a year");
  });

  it("says one figure when two cent amounts round to the same dollar", () => {
    expect(spokenSavingsRange(12_001, 12_049)).toBe("120 dollars a year");
  });
});

describe("savingsWriteFailure", () => {
  it("says the outcome is unknown when no answer came or a crash gave no reason", () => {
    expect(savingsWriteFailure(failure(undefined), WORDING)).toBe("unsure");
    expect(savingsWriteFailure(failure(500), WORDING)).toBe("unsure");
  });

  it("says a 403 is view-only access, or the demo's own refusal", () => {
    expect(savingsWriteFailure(failure(403, "Forbidden"), WORDING)).toBe(WRITE_MESSAGES.viewOnly);
  });

  it("says a 404 is gone only for a write that names a gone wording", () => {
    expect(savingsWriteFailure(failure(404, "Not found"), WORDING)).toBe("gone");
    expect(savingsWriteFailure(failure(404, "Not found"), { unsure: "unsure", fallback: "fallback" })).toBe("fallback");
  });

  it("shows the server's own reason for a conflict, a bad value or a limit, and the fallback for any other refusal", () => {
    expect(savingsWriteFailure(failure(429, "Test limit reached"), WORDING)).toBe("Test limit reached");
    expect(savingsWriteFailure(failure(409, "Test already running"), WORDING)).toBe("Test already running");
    expect(savingsWriteFailure(failure(400, "Developer words"), WORDING)).toBe("fallback");
    expect(savingsWriteFailure(failure(503, "Not set up"), WORDING)).toBe("fallback");
  });
});

describe("savingsFinishedWords", () => {
  const run = (status: "succeeded" | "failed") => ({ id: "r1", trigger: "manual" as const, status, started_at: "2026-11-27T12:00:00", finished_at: null, error_type: null, ideas_found: 0 });

  it("counts the open ideas, in the singular for one", () => {
    expect(savingsFinishedWords({ latest_run: run("succeeded"), ideas: [] })).toBe(MESSAGES.finished(0));
    expect(MESSAGES.finished(1)).toBe("Research finished. 1 open idea.");
    expect(MESSAGES.finished(3)).toBe("Research finished. 3 open ideas.");
  });

  it("says nothing for a failed run, which has its own notice", () => {
    expect(savingsFinishedWords({ latest_run: run("failed"), ideas: [] })).toBeUndefined();
    expect(MSG.lastRunFailed).toBeTruthy();
  });
});
