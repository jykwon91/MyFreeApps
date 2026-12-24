import { DIRECTIONS_COPY } from "../data/worldMap/directionsCopy";
import { formatYards } from "./geometry";
import type { InsideRun } from "./insideRuns";

/** Height change worth saying in the heading. */
const CLIMB_YARDS = 8;

/** ", climbing 12 yd" / ", going down 9 yd" for a stretch that changes height, else "". */
export function insideClimbText(climb: number): string {
  if (Math.abs(climb) < CLIMB_YARDS) return "";
  return climb > 0 ? `, climbing ${formatYards(climb)}` : `, going down ${formatYards(-climb)}`;
}

export interface InsideSketchText {
  title: string;
  startLabel: string;
  endLabel: string;
  /** The first numbered line's number, as the walk's full list numbers it. */
  first: number;
  /** What a screen reader says of the drawing. */
  label: string;
}

/** The words around one inside stretch's sketch. */
export function insideSketchText(run: InsideRun, destination: string): InsideSketchText {
  const where = run.name || "inside";
  return {
    title: DIRECTIONS_COPY.insideTitle(run.name),
    startLabel: run.startsInside ? DIRECTIONS_COPY.insideStartYou : DIRECTIONS_COPY.insideStartWayIn,
    endLabel: run.endsInside ? destination : DIRECTIONS_COPY.insideEndWayOut,
    first: run.firstStep + 1,
    label: DIRECTIONS_COPY.insideSketchLabel(where, run.steps.length, Math.round(run.yards)),
  };
}
