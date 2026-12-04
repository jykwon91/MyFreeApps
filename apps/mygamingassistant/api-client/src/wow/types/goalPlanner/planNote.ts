import type { PlanNoteKind } from "./planNoteKind";

/** Something the player should know about the plan. */
export interface PlanNote {
  kind: PlanNoteKind;
  text: string;
}
