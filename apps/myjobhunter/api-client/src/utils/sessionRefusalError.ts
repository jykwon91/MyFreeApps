import type { RefinementSession } from "../types/resume-refinement/refinement-session";

/**
 * An answer that saved the user's action but held back the next suggestion, as the error a refused
 * call would have raised, so one message path (`aiActionErrorMessage`) words it. Null for a full answer.
 * It carries the answer's own status (200): the action reached the server and was saved, so a write that is safe
 * to repeat (`repeatableWriteFailure`) words it from its code instead of saying "no answer came back".
 */
export function sessionRefusalError(
  answer: unknown,
): { status: number; data: { detail: { code: string; reason: string } } } | null {
  const refusal = (answer as Pick<RefinementSession, "ai_refusal"> | null | undefined)?.ai_refusal;
  return refusal ? { status: 200, data: { detail: { code: refusal.code, reason: refusal.reason } } } : null;
}
