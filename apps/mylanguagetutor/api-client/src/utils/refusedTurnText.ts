import type { TurnFailure } from "../types/session/turn-failure";

/**
 * The words of a turn that failed before it had a transcript bubble (check refused, connection down,
 * session gone), which the typed field puts back so the learner doesn't retype them. A turn with a
 * bubble keeps its words there.
 */
export function refusedTurnText(failure: TurnFailure | null): string | undefined {
  return failure && failure.entryKey === null ? failure.text : undefined;
}
