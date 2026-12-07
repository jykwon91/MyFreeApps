import type { ItemQuality } from "@mygamingassistant/api-client/wow/data/itemSlots";
import { ITEM_STATS_LINE, type ItemStatsBlockLine } from "@mygamingassistant/api-client/wow/types/itemPages/itemStatsBlockLine";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { useWowQualityColors } from "../../../hooks/useWowQualityColors";
import { useWowToneColors } from "../../../hooks/useWowToneColors";

/** One line of the tooltip block, coloured as the game prints its kind: green for Equip effects, gold for the item level. */
export default function ItemStatsLine({ line, quality }: { line: ItemStatsBlockLine; quality: ItemQuality }) {
  const { colors, spacing, fontSize } = useTheme();
  const qualityColors = useWowQualityColors();
  const tones = useWowToneColors();
  const size = fontSize.md;
  switch (line.kind) {
    case ITEM_STATS_LINE.name:
      return <Text style={{ fontSize: size, fontWeight: "600", color: qualityColors[quality] }}>{line.text}</Text>;
    case ITEM_STATS_LINE.bindPending:
      return null;
    case ITEM_STATS_LINE.slot:
      return (
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: spacing.md }}>
          <Text style={{ flexShrink: 1, fontSize: size, color: colors.foreground }}>{line.text}</Text>
          {line.right ? <Text style={{ flexShrink: 1, fontSize: size, color: colors.foreground }}>{line.right}</Text> : null}
        </View>
      );
    case ITEM_STATS_LINE.muted:
      return <Text style={{ fontSize: size, color: colors.mutedForeground }}>{line.text}</Text>;
    case ITEM_STATS_LINE.equip:
      return <Text style={{ fontSize: size, color: tones.success }}>{line.text}</Text>;
    case ITEM_STATS_LINE.itemLevel:
      return <Text style={{ fontSize: size, color: tones.caution }}>{line.text}</Text>;
    case ITEM_STATS_LINE.vendorPrice:
      return <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground, paddingTop: spacing.xs }}>{line.text}</Text>;
    case ITEM_STATS_LINE.plain:
      return <Text style={{ fontSize: size, color: colors.foreground }}>{line.text}</Text>;
  }
}
