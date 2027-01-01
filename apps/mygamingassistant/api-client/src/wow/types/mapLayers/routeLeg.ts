import type { StepKind } from "../../worldMap/directions";
import type { ArtPixel } from "./artPixel";

/** One drawn leg of the trip on a map: where it runs (map art pixels), how you travel it, and the step it ends at. */
export interface RouteLeg {
  points: ArtPixel[];
  kind: StepKind;
  /** The step this leg ends at (1-based). */
  number: number;
}
