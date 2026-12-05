import { SPELLBOOK_COPY } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookCopy";
import type { SpellbookSpell } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookSpell";
import type { SpellFirstLevelLine } from "../types/SpellFirstLevelLine";

export function spellFirstLevelLine(spell: SpellbookSpell): SpellFirstLevelLine {
  const ranks = spell.ranks.length > 1 ? SPELLBOOK_COPY.rankCount(spell.ranks.length) : null;
  if (spell.firstLevel !== null) {
    const isClassic = spell.ranks.find((rank) => rank.level === spell.firstLevel)?.levelClassic ?? false;
    return { lead: `${SPELLBOOK_COPY.from} ${SPELLBOOK_COPY.level(spell.firstLevel)}`, ranks, isClassic };
  }
  const lead = spell.talent !== null ? SPELLBOOK_COPY.opensInTalentTree : SPELLBOOK_COPY.levelUnknown;
  return { lead, ranks, isClassic: false };
}
