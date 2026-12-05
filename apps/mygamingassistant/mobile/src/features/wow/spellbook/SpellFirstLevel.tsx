import { SPELLBOOK_CLASSIC_DETAIL } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookProvenance";
import { spellFirstLevelLine } from "@mygamingassistant/api-client/wow/lib/spellbook/spellFirstLevelLine";
import type { SpellbookSpell } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookSpell";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import ProvenanceBadge from "../shared/ProvenanceBadge";

/** "From Level 4 · 11 ranks", tagged Classic data when only Classic gives that level. */
export default function SpellFirstLevel({ spell }: { spell: SpellbookSpell }) {
  const { colors, spacing, fontSize } = useTheme();
  const { lead, ranks, isClassic } = spellFirstLevelLine(spell);
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  if (!isClassic) return <Text style={muted}>{[lead, ranks].filter(Boolean).join(" · ")}</Text>;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
      <Text style={muted}>{lead}</Text>
      <ProvenanceBadge detail={SPELLBOOK_CLASSIC_DETAIL.level} provenance={PROVENANCE.classic} />
      {ranks ? <Text style={muted}>{`· ${ranks}`}</Text> : null}
    </View>
  );
}
