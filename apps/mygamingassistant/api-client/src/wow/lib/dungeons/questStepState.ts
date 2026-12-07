import type { QuestStepState } from "../../types/dungeons/questStepState";

/** Where a step's tick comes from. Battle.net wins: it can't be unticked here, and Clear leaves it. */
export function questStepState(id: number, manual: ReadonlySet<number>, battleNet: ReadonlySet<number>): QuestStepState {
  if (battleNet.has(id)) return "battleNet";
  return manual.has(id) ? "manual" : "open";
}
