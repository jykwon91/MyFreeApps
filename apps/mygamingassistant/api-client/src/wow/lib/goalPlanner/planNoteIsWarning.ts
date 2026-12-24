import { PLAN_NOTE_KIND, type PlanNoteKind } from "../../types/goalPlanner/planNoteKind";

/** Notes that stop the plan working as written; the rest are just good to know. */
const WARNING_KINDS: ReadonlySet<PlanNoteKind> = new Set([PLAN_NOTE_KIND.level, PLAN_NOTE_KIND.skill, PLAN_NOTE_KIND.tooMany, PLAN_NOTE_KIND.noSource, PLAN_NOTE_KIND.offRoute]);

export function planNoteIsWarning(kind: PlanNoteKind): boolean {
  return WARNING_KINDS.has(kind);
}
