import type { FarmPart } from "./farmPart";

/** One line of a farm card, in the order it reads. `id` is distinct within a card. */
export interface FarmLine {
  id: "kill" | "skin" | "cloth" | "skinnable" | "greens" | "recipes" | "pack";
  /** The camp line: said quieter than what the farm pays. */
  muted?: boolean;
  parts: readonly FarmPart[];
}
