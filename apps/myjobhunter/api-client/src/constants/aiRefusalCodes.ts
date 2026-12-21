/** `detail.code` of a refused AI call: a spent daily cap (429), AI switched off (429) or not open to this user (403). */
export const AI_REFUSAL_CODES = ["ai_daily_limit_reached", "ai_capacity_reached", "ai_disabled", "ai_not_enabled"] as const;
