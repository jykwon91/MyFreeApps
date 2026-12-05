import { CHANGE_LABEL, SPELLBOOK_COPY } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookCopy";
import { changesHref, downrankHref, talentHref } from "@mygamingassistant/api-client/wow/lib/spellbook/spellbookLinks";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import type { SpellbookSpell } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookSpell";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";

interface SpellCardLinksProps {
  classId: WowClassId;
  spell: SpellbookSpell;
}

/** Where the spell leads: the changes feed, its talent, the downrank calculator. Each shows once the app has that page. */
export default function SpellCardLinks({ classId, spell }: SpellCardLinksProps) {
  const { change } = spell;
  return (
    <>
      {change !== null ? (
        <WowLink href={changesHref(classId, spell.name)}>
          {(open) => <TextLink label={SPELLBOOK_COPY.changeLink(CHANGE_LABEL[change])} onPress={open} />}
        </WowLink>
      ) : null}
      {spell.talent !== null ? (
        <WowLink href={talentHref(classId, spell.talent)}>{(open) => <TextLink label={SPELLBOOK_COPY.talentLink} onPress={open} />}</WowLink>
      ) : null}
      {spell.downrank !== null ? (
        <WowLink href={downrankHref(spell.downrank)}>{(open) => <TextLink label={SPELLBOOK_COPY.downrankLink} onPress={open} />}</WowLink>
      ) : null}
    </>
  );
}
