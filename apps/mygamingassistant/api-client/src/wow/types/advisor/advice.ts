import type { AdviceFlag } from "./adviceFlag";
import type { AdviceUnknown } from "./adviceUnknown";

export interface Advice {
  /** Best first within each group. */
  flags: readonly AdviceFlag[];
  unknowns: readonly AdviceUnknown[];
}
