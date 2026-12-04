import type { Macro } from "./macro";
import type { MacroKind } from "./macroKind";

/** One kind of macro within a class's list ("Hover cast", "Pet", ...). */
export interface MacroKindGroup {
  kind: MacroKind;
  macros: readonly Macro[];
}
