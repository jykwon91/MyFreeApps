import type { AdviceFlag } from "./adviceFlag";
import type { AdviceUnknown } from "./adviceUnknown";

/** What one check found. */
export interface CheckResult {
  flags: AdviceFlag[];
  unknowns: AdviceUnknown[];
}
