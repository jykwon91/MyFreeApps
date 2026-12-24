import { AlertTriangle, Info } from "lucide-react";
import { GOAL_PLANNER_TEXT } from "@mygamingassistant/api-client/wow/data/goalPlanner/goalPlannerText";
import { planNoteIsWarning } from "@mygamingassistant/api-client/wow/lib/goalPlanner/planNoteIsWarning";
import type { PlanNote } from "@mygamingassistant/api-client/wow/types/goalPlanner/planNote";

/** What the plan couldn't do or can't count on. */
export default function GoalPlanNotes({ notes }: { notes: readonly PlanNote[] }) {
  if (!notes.length) return null;
  return (
    <section className="rounded-lg border bg-card p-3 space-y-1" aria-labelledby="goal-notes-heading" data-testid="plan-notes">
      <h3 id="goal-notes-heading" className="text-sm font-semibold">
        {GOAL_PLANNER_TEXT.notesHeading}
      </h3>
      <ul className="space-y-1">
        {notes.map((note) => {
          const Icon = planNoteIsWarning(note.kind) ? AlertTriangle : Info;
          return (
            <li key={note.text} className="flex gap-2 text-sm" data-testid={`plan-note-${note.kind}`}>
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              <span>{note.text}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
