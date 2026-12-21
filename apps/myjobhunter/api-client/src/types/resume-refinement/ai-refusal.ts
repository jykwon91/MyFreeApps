import type { AiRefusalCode } from "../ai-refusal-code";

/** Why the next suggestion was not made after the user's action was saved (the daily cap is spent). */
export interface AiRefusal {
  code: AiRefusalCode;
  reason: string;
  retry_after_seconds: number | null;
}
