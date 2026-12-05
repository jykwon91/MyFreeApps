import type { MacroClassGroup } from "@mygamingassistant/api-client/wow/types/macros/macroClassGroup";
import type { MacroListRow } from "../types/MacroListRow";

/**
 * The classes' macros as one flat list, so only the rows on screen are drawn. A class gets its own heading only where
 * there is more than one to tell apart.
 */
export function macroListRows(groups: readonly MacroClassGroup[]): MacroListRow[] {
  return groups.flatMap(({ wowClass, kinds }): MacroListRow[] => [
    ...(groups.length > 1 ? [{ type: "class" as const, key: wowClass.id, wowClass }] : []),
    ...kinds.flatMap(({ kind, macros }): MacroListRow[] => [
      { type: "kind", key: `${wowClass.id}-${kind}`, kind },
      ...macros.map((macro) => ({ type: "macro" as const, key: macro.id, macro })),
    ]),
  ]);
}
