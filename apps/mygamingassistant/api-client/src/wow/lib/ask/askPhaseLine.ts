import { ASK_COPY } from "../../data/ask/askCopy";
import { ASK_PHASE } from "../../data/ask/askPhases";
import type { AskPhase } from "../../types/ask/askPhase";

/** The line for what an answer is doing right now: the human check, or thinking; while tools run, their own step lines say it. */
export function askPhaseLine(phase: AskPhase, steps: readonly string[]): string | null {
  if (phase === ASK_PHASE.checking) return ASK_COPY.checking;
  if (phase === ASK_PHASE.thinking) return ASK_COPY.thinking;
  return steps.length ? null : ASK_COPY.thinking;
}
