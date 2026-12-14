import type { SimAssumedEffect } from "./simAssumedEffect";
import type { SimEffect } from "./simEffect";

/** What one candidate's numbers leave out, or take for granted. */
export interface SimNotCounted {
  gained: SimEffect[];
  lost: SimEffect[];
  assumptions: string[];
  /** Effects modelled on an assumption that the change brings in and takes away. */
  assumed: { gained: SimAssumedEffect[]; lost: SimAssumedEffect[] };
}
