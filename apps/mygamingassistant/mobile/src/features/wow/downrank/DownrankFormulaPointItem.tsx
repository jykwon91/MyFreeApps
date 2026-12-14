import { checkedProvenanceTag } from "@mygamingassistant/api-client/wow/data/provenance/noSourceTags";
import type { DownrankFormulaPoint } from "@mygamingassistant/api-client/wow/types/downrank/downrankFormulaPoint";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import ProvenanceChip from "../shared/ProvenanceChip";

/** One rule, then each source's tag with what it means here: written out, since this is already inside a sheet. */
export default function DownrankFormulaPointItem({ point }: { point: DownrankFormulaPoint }) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{`• ${point.text}`}</Text>
      {point.tags.map(checkedProvenanceTag).map((tag) => (
        <View key={tag.provenance} style={{ gap: spacing.xs }}>
          <ProvenanceChip tag={tag} />
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{tag.detail}</Text>
        </View>
      ))}
    </View>
  );
}
