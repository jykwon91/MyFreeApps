import type { FarmPart } from "./farmPart";

/** A run of a farm line's parts that are all stressed or all plain. */
export interface FarmPartGroup {
  isStrong: boolean;
  parts: FarmPart[];
}
