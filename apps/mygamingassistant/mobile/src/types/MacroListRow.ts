import type { WowClass } from "@mygamingassistant/api-client/wow/data/classes";
import type { Macro } from "@mygamingassistant/api-client/wow/types/macros/macro";
import type { MacroKind } from "@mygamingassistant/api-client/wow/types/macros/macroKind";

/** One row of the macros-by-class list: a class heading, a kind heading or a macro. */
export type MacroListRow =
  | { type: "class"; key: string; wowClass: WowClass }
  | { type: "kind"; key: string; kind: MacroKind }
  | { type: "macro"; key: string; macro: Macro };
