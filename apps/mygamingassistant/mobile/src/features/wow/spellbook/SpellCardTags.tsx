import { CHANGE_LABEL, SPELLBOOK_COPY } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookCopy";
import { SPELLBOOK_RACE_NAMES } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookRaces";
import type { SpellbookSpell } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookSpell";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import SpellTag from "./SpellTag";

/** Small facts under the name: different from Classic or new, talent, passive, and the races that learn it. */
export default function SpellCardTags({ spell }: { spell: SpellbookSpell }) {
  const { spacing } = useTheme();
  const isPassive = spell.ranks.every((rank) => rank.passive);
  const races = spell.races.map((race) => SPELLBOOK_RACE_NAMES[race] ?? SPELLBOOK_COPY.unnamedRace(race));
  if (spell.change === null && spell.talent === null && !isPassive && races.length === 0) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
      {spell.change !== null ? <SpellTag isDashed label={CHANGE_LABEL[spell.change]} /> : null}
      {spell.talent !== null ? <SpellTag label={SPELLBOOK_COPY.talentTag} /> : null}
      {isPassive ? <SpellTag label={SPELLBOOK_COPY.passive} /> : null}
      {races.length > 0 ? <SpellTag label={SPELLBOOK_COPY.racesOnly(races)} /> : null}
    </View>
  );
}
