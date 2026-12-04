import type { ChangeEntry } from "./changeEntry";

export interface ClassChanges {
  /** Changed talents for this class. */
  talents: readonly ChangeEntry[];
  /** Changed class spells for this class. */
  spells: readonly ChangeEntry[];
}
