import { ALL_MACRO_CLASSES } from "@mygamingassistant/api-client/wow/data/macros/macroClassFilter";
import type { MacroClassFilter } from "@mygamingassistant/api-client/wow/types/macros/macroClassFilter";

/** The class whose macros are listed: the one picked, or every class when `withMacros` doesn't have it. */
export function shownMacroClass(picked: MacroClassFilter, withMacros: readonly MacroClassFilter[]): MacroClassFilter {
  return withMacros.includes(picked) ? picked : ALL_MACRO_CLASSES;
}
