import type { SimDirection } from "./simDirection";

/** One judged number in words: "+3.2% DPS". */
export interface SimGain {
  text: string;
  outcome: SimDirection;
}
