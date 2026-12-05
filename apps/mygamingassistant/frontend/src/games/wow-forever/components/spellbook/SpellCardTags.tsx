import { SPELLBOOK_RACE_NAMES } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookRaces";
import type { SpellbookSpell } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookSpell";
import { CHANGE_LABEL, SPELLBOOK_COPY } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookCopy";

const TAG = "rounded-full border px-2 text-xs";

/** Small facts next to the name: different from Classic / new, talent, passive, and the races that learn it. */
export default function SpellCardTags({ spell }: { spell: SpellbookSpell }) {
  const passive = spell.ranks.every((r) => r.passive);
  return (
    <div className="flex flex-wrap gap-1.5">
      {spell.change !== null ? (
        <span className={`${TAG} border-dashed`} data-testid="spell-different-tag">
          {CHANGE_LABEL[spell.change]}
        </span>
      ) : null}
      {spell.talent !== null ? <span className={TAG}>{SPELLBOOK_COPY.talentTag}</span> : null}
      {passive ? <span className={TAG}>{SPELLBOOK_COPY.passive}</span> : null}
      {spell.races.length ? (
        <span className={TAG}>{SPELLBOOK_COPY.racesOnly(spell.races.map((r) => SPELLBOOK_RACE_NAMES[r] ?? SPELLBOOK_COPY.unnamedRace(r)))}</span>
      ) : null}
    </div>
  );
}
