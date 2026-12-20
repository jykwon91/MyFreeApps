import { CLASSIC_RULE_TAG } from "@mygamingassistant/api-client/wow/data/provenance/provenanceTags";
import { skinBandLine, skinBandNote } from "@mygamingassistant/api-client/wow/gathering/skinBandText";
import type { ItemRef } from "@mygamingassistant/api-client/wow/types/itemRef";
import type { SkinBand } from "@mygamingassistant/api-client/wow/types/gathering/skinBand";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GATHERING_MESSAGES, GATHERING_TEST_IDS } from "../../../constants/wowGathering";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import GatheringItemName from "./GatheringItemName";

interface SkinBandCardProps {
  band: SkinBand;
  /** What beasts in the band skin into, main leather first. */
  leathers: readonly ItemRef[];
}

/** "Skill 115, level 18: skin beasts level 15–20", what they skin into, and why the band stops there. */
export default function SkinBandCard({ band, leathers }: SkinBandCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const note = skinBandNote(band);
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={GATHERING_TEST_IDS.skinNow}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
        <Text style={{ flexShrink: 1, fontSize: fontSize.md, fontWeight: "700", color: colors.foreground }}>{skinBandLine(band)}</Text>
        <ProvenanceBadge {...CLASSIC_RULE_TAG} />
      </View>
      {leathers.length > 0 ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{GATHERING_MESSAGES.theySkinInto}</Text> : null}
      {leathers.map((leather) => (
        <GatheringItemName itemId={leather.id} key={leather.name} name={leather.name} />
      ))}
      {note ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{note}</Text> : null}
    </View>
  );
}
