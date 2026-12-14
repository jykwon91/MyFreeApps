import type { SimEffect } from "./simEffect";

/** What one candidate's numbers leave out, or take for granted. */
export interface SimNotCounted {
  gained: SimEffect[];
  lost: SimEffect[];
  assumptions: string[];
}
