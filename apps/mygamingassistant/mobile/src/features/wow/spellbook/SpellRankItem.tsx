import { spellRankFacts } from "@mygamingassistant/api-client/wow/lib/spellbook/spellRankFacts";
import { SPELLBOOK_COPY } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookCopy";
import { SPELLBOOK_CLASSIC_DETAIL } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookProvenance";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { SpellbookRank } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookRank";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PROVENANCE_BADGE_HIT_SLOP } from "../../../constants/provenance";
import { SPELLBOOK_TEST_IDS } from "../../../constants/wowSpellbook";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import SpellTag from "./SpellTag";

/** One rank: its label, learn level and how it's learned, then its tooltip. */
export default function SpellRankItem({ rank }: { rank: SpellbookRank }) {
  const { colors, spacing, fontSize } = useTheme();
  const facts = spellRankFacts(rank);
  const body = { fontSize: fontSize.sm, color: colors.foreground };
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  // Two tags that wrap onto two lines need room between them, or one's touch area covers the other.
  const tagged = facts.filter((fact) => fact.classicDetail !== null).length;
  return (
    <View style={{ gap: spacing.sm, paddingVertical: PROVENANCE_BADGE_HIT_SLOP, borderTopWidth: 1, borderColor: colors.border }} testID={SPELLBOOK_TEST_IDS.rank}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.md, rowGap: tagged > 1 ? 2 * PROVENANCE_BADGE_HIT_SLOP : spacing.xs }}>
        {rank.label ? <Text style={[body, { fontWeight: "600" }]}>{rank.label}</Text> : null}
        {facts.map((fact) => (
          <View key={fact.text} style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
            <Text style={body}>{fact.text}</Text>
            {fact.classicDetail ? <ProvenanceBadge detail={fact.classicDetail} provenance={PROVENANCE.classic} /> : null}
          </View>
        ))}
        {rank.passive ? <Text style={muted}>{SPELLBOOK_COPY.passive}</Text> : null}
        {rank.changed ? <SpellTag isDashed label={SPELLBOOK_COPY.rankChanged} /> : null}
      </View>
      <Text style={rank.text === null ? muted : body}>{rank.text ?? SPELLBOOK_COPY.noTooltip}</Text>
      {rank.textClassic ? <ProvenanceBadge detail={SPELLBOOK_CLASSIC_DETAIL.text} provenance={PROVENANCE.classic} /> : null}
    </View>
  );
}
