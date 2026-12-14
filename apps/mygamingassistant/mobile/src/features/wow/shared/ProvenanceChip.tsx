import { checkedProvenanceTag } from "@mygamingassistant/api-client/wow/data/provenance/noSourceTags";
import { PROVENANCE_ICON } from "@mygamingassistant/api-client/wow/data/provenance/provenanceIcons";
import { PROVENANCE_LABEL } from "@mygamingassistant/api-client/wow/data/provenance/provenanceLabels";
import type { ProvenanceTag } from "@mygamingassistant/api-client/wow/types/provenance/provenanceTag";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PROVENANCE_ICON_SIZE } from "../../../constants/provenance";
import { WOW_SYMBOLS } from "../../../constants/wowSymbols";

/** A tag's picture and words (a whole tag, so a "No Forever source" chip always comes with its evidence) in a plain outline. Tags differ by those, never by colour. */
export default function ProvenanceChip({ tag }: { tag: ProvenanceTag }) {
  const { provenance } = checkedProvenanceTag(tag);
  const { colors, spacing, radius, fontSize } = useTheme();
  const Icon = WOW_SYMBOLS[PROVENANCE_ICON[provenance]];
  return (
    <View
      style={{
        alignSelf: "flex-start",
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.xs,
        paddingHorizontal: spacing.sm,
        paddingVertical: spacing.xs,
        borderWidth: 1,
        borderRadius: radius.md,
        borderColor: colors.inputBorder,
      }}
    >
      {Icon ? <Icon color={colors.mutedForeground} size={PROVENANCE_ICON_SIZE} /> : null}
      <Text style={{ fontSize: fontSize.xs, color: colors.foreground }}>{PROVENANCE_LABEL[provenance]}</Text>
    </View>
  );
}
