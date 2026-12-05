import type { SpellbookSpell } from "../../types/spellbook/spellbookSpell";
import type { SpellbookTab } from "../../types/spellbook/spellbookTab";
import type { SpellTabGroup } from "../../types/spellbook/spellTabGroup";

/** The spells under their spell tabs, in the tabs' order, leaving out tabs with none. */
export function spellsByTab(tabs: readonly SpellbookTab[], spells: readonly SpellbookSpell[]): SpellTabGroup[] {
  return tabs.map((tab) => ({ tab, spells: spells.filter((spell) => spell.tab === tab.id) })).filter((group) => group.spells.length > 0);
}
