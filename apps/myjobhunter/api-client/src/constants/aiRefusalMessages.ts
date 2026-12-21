import type { AiRefusalCode } from "../types/ai-refusal-code";

/** Used only when the server's own `reason` (which names the reset time) is missing. */
export const AI_REFUSAL_MESSAGES: Record<AiRefusalCode, string> = {
  ai_daily_limit_reached: "You've reached today's limit for AI features. It resets at midnight UTC.",
  ai_capacity_reached: "AI features are at capacity for today. Try again after midnight UTC.",
  ai_disabled: "AI features are temporarily off.",
  ai_not_enabled: "AI features are in private testing.",
};
