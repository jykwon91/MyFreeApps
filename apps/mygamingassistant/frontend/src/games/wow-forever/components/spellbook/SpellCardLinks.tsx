import { Link } from "react-router-dom";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { changesHref, downrankHref, talentHref } from "@mygamingassistant/api-client/wow/lib/spellbook/spellbookLinks";
import type { SpellbookSpell } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookSpell";
import { CHANGE_LABEL, SPELLBOOK_COPY } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookCopy";

const LINK = "inline-flex min-h-[44px] items-center rounded-md px-1 text-sm text-primary underline-offset-2 hover:underline";

interface SpellCardLinksProps {
  classId: WowClassId;
  spell: SpellbookSpell;
}

/** Where the spell leads: the Changes feed (the "different from Classic" marker), the talent, the downrank calculator. */
export default function SpellCardLinks({ classId, spell }: SpellCardLinksProps) {
  if (spell.change === null && spell.talent === null && spell.downrank === null) return null;
  return (
    <div className="flex flex-wrap gap-x-3">
      {spell.change !== null ? (
        <Link to={changesHref(classId, spell.name)} className={LINK} data-testid="spell-change-link">
          {SPELLBOOK_COPY.changeLink(CHANGE_LABEL[spell.change])}
        </Link>
      ) : null}
      {spell.talent !== null ? (
        <Link to={talentHref(classId, spell.talent)} className={LINK} data-testid="spell-talent-link">
          {SPELLBOOK_COPY.talentLink}
        </Link>
      ) : null}
      {spell.downrank !== null ? (
        <Link to={downrankHref(spell.downrank)} className={LINK} data-testid="spell-downrank-link">
          {SPELLBOOK_COPY.downrankLink}
        </Link>
      ) : null}
    </div>
  );
}
