import type { WowClassId } from "../../data/classes";
import type { ALL_MACRO_CLASSES } from "../../data/macros/macroClassFilter";

/** The Macros page's class picker: one class, or every class. */
export type MacroClassFilter = WowClassId | typeof ALL_MACRO_CLASSES;
