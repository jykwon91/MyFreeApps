import type { RefinementSession } from "../types/resume-refinement/refinement-session";

/**
 * An answer that saved the user's action but held back the next suggestion, as the error a refused
 * call would have raised, so one message path (`aiActionErrorMessage`) words it. Null for a full answer.
 */
export function sessionRefusalError(answer: unknown): { data: { detail: { code: string; reason: string } } } | null {
  const refusal = (answer as Pick<RefinementSession, "ai_refusal"> | null | undefined)?.ai_refusal;
  return refusal ? { data: { detail: { code: refusal.code, reason: refusal.reason } } } : null;
}
