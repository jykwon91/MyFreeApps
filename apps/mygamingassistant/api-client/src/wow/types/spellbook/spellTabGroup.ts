import type { SpellbookSpell } from "./spellbookSpell";
import type { SpellbookTab } from "./spellbookTab";

/** A spell tab and the spells listed under it. */
export interface SpellTabGroup {
  tab: SpellbookTab;
  spells: SpellbookSpell[];
}
