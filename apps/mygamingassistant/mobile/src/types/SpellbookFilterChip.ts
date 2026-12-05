import type { SPELLBOOK_FILTER_KIND } from "../constants/wowSpellbook";

/** A spellbook filter from the sheet that is on, as the removable chip above the spells shows it. */
export interface SpellbookFilterChip {
  kind: (typeof SPELLBOOK_FILTER_KIND)[keyof typeof SPELLBOOK_FILTER_KIND];
  value: string;
  label: string;
}
