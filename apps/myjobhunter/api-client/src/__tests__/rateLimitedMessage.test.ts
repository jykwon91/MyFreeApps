import { describe, expect, it } from "vitest";
import { AI_REFUSAL_CODES } from "../constants/aiRefusalCodes";
import { AI_REFUSAL_MESSAGES } from "../constants/aiRefusalMessages";
import { RATE_LIMITED_MESSAGES } from "../constants/rateLimitedMessages";
import type { RateLimitedAction } from "../types/rate-limited-action";
import { rateLimitedMessage } from "../utils/rateLimitedMessage";

const ACTIONS = Object.keys(RATE_LIMITED_MESSAGES) as RateLimitedAction[];
const limited = { status: 429, data: { detail: "Too many attempts" } };

describe("rateLimitedMessage", () => {
  it("gives each action its own plain message for a 429", () => {
    for (const action of ACTIONS) {
      expect(rateLimitedMessage(limited, action)).toBe(RATE_LIMITED_MESSAGES[action]);
    }
    expect(new Set(ACTIONS.map((action) => rateLimitedMessage(limited, action))).size).toBe(ACTIONS.length);
  });

  it("names the action and never the server's generic line or an invented wait", () => {
    expect(rateLimitedMessage(limited, "companyResearch")).toBe(
      "You've run a lot of company research recently. Try again in a few minutes.",
    );
    for (const action of ACTIONS) {
      expect(rateLimitedMessage(limited, action)).not.toContain("Too many attempts");
      expect(rateLimitedMessage(limited, action)).not.toMatch(/\d/);
    }
  });

  it("is null for any other failure, so the caller keeps the server's own message", () => {
    expect(rateLimitedMessage({ status: 500, data: {} }, "resumeUpload")).toBeNull();
    expect(rateLimitedMessage({ status: 400 }, "resumeUpload")).toBeNull();
    expect(rateLimitedMessage(new Error("Network Error"), "resumeUpload")).toBeNull();
    expect(rateLimitedMessage(null, "resumeUpload")).toBeNull();
  });

  it("shows the server's message, with its reset time, for a daily AI cap", () => {
    const reason = "You've reached today's limit for AI features. It resets in 5h 12m (midnight UTC).";
    for (const code of ["ai_daily_limit_reached", "ai_capacity_reached"]) {
      const capped = { status: 429, data: { detail: { code, reason, retry_after_seconds: 18720 } } };
      expect(rateLimitedMessage(capped, "jobPosting")).toBe(reason);
    }
  });

  it("says AI is off, or in private testing, in the server's words whatever the status", () => {
    const off = { status: 429, data: { detail: { code: "ai_disabled", reason: "AI features are temporarily off." } } };
    const closed = { status: 403, data: { detail: { code: "ai_not_enabled", reason: "AI features are in private testing." } } };
    expect(rateLimitedMessage(off, "jobPosting")).toBe("AI features are temporarily off.");
    expect(rateLimitedMessage(closed, "resumeRefinement")).toBe("AI features are in private testing.");
  });

  it("falls back to our fixed line for a refusal with no reason, and to the per-action line for an unknown code", () => {
    const noReason = { status: 403, data: { detail: { code: "ai_not_enabled" } } };
    expect(rateLimitedMessage(noReason, "jobPosting")).toBe(AI_REFUSAL_MESSAGES.ai_not_enabled);
    const unknown = { status: 429, data: { detail: { code: "other", reason: "x" } } };
    expect(rateLimitedMessage(unknown, "jobPosting")).toBe(RATE_LIMITED_MESSAGES.jobPosting);
    expect(rateLimitedMessage({ status: 403, data: { detail: { code: "other" } } }, "jobPosting")).toBeNull();
  });

  it("has a message for every refusal code", () => {
    for (const code of AI_REFUSAL_CODES) expect(AI_REFUSAL_MESSAGES[code]).toBeTruthy();
  });
});
