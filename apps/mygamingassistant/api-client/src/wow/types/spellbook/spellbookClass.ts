import type { WowClassId } from "../../data/classes";
import type { SpellbookDemon } from "./spellbookDemon";
import type { SpellbookSpell } from "./spellbookSpell";
import type { SpellbookTab } from "./spellbookTab";

/** One class's spellbook, decoded. */
export interface SpellbookClass {
  classId: WowClassId;
  clientBuild: string;
  tabs: readonly SpellbookTab[];
  spells: readonly SpellbookSpell[];
  /** The Warlock's demons; empty for every other class. */
  demons: readonly SpellbookDemon[];
}
