import type { WowClassId } from "../../data/classes";
import type { SpellbookDemon } from "./spellbookDemon";
import type { SpellbookFileSpell } from "./spellbookFileSpell";
import type { SpellbookTab } from "./spellbookTab";

/** `data/spellbook/<class>.json` — generated from the Forever client by `scripts.wow_spellbook.build`. */
export interface SpellbookFile {
  source: string;
  clientBuild: string;
  classId: WowClassId;
  tabs: SpellbookTab[];
  /** Warlock only: each demon and what it learns at which level. */
  demons?: SpellbookDemon[];
  spells: SpellbookFileSpell[];
}
