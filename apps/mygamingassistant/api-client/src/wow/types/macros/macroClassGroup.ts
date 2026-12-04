import type { WowClass } from "../../data/classes";
import type { MacroKindGroup } from "./macroKindGroup";

/** One class's ready-made macros, by kind, as the Macros page lists them. */
export interface MacroClassGroup {
  wowClass: WowClass;
  kinds: readonly MacroKindGroup[];
}
