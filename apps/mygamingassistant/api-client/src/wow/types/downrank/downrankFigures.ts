import type { DownrankFigure } from "./downrankFigure";

/** A rank's figures: the ones that decide which rank to cast, then what they're made from. */
export interface DownrankFigures {
  headline: readonly DownrankFigure[];
  detail: readonly DownrankFigure[];
}
