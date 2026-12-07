import { formatPrice } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { ITEM_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemPageCopy";
import { SLOT_LABELS } from "@mygamingassistant/api-client/wow/data/itemSlots";
import { bindText } from "@mygamingassistant/api-client/wow/lib/itemPages/describeItem";
import { decodeItemFacts } from "@mygamingassistant/api-client/wow/lib/itemPages/decodeItemFacts";
import { hiddenEffectsText, reputationText, skillText } from "@mygamingassistant/api-client/wow/lib/itemPages/otherItemText";
import type { OtherItem } from "@mygamingassistant/api-client/wow/types/itemPages/otherItem";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { ITEM_TEST_IDS } from "../../../constants/wowItems";
import { useWowQualityColors } from "../../../hooks/useWowQualityColors";
import { useWowToneColors } from "../../../hooks/useWowToneColors";

/** A reward item that isn't gear, as its in-game tooltip words it: what it does, then its flavour text, then what a vendor asks. */
export default function OtherItemBlock({ item }: { item: OtherItem }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const qualityColors = useWowQualityColors();
  const tones = useWowToneColors();
  const silent = item.effects.length === 0 && item.hiddenEffects === 0 && !item.description;
  const line = { fontSize: fontSize.md, color: colors.foreground };
  const { bind } = decodeItemFacts({ bind: item.bind ?? undefined });
  return (
    <View
      accessibilityLabel={ITEM_PAGE_COPY.otherDescriptionLabel}
      style={{ gap: spacing.xs, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
      testID={ITEM_TEST_IDS.other}
    >
      <Text style={{ ...line, fontWeight: "600", color: qualityColors[item.quality] }}>{item.name}</Text>
      {bind ? <Text style={line}>{bindText(bind)}</Text> : null}
      {item.slot ? <Text style={line}>{SLOT_LABELS[item.slot]}</Text> : null}
      {item.armor ? <Text style={line}>{item.armor} Armor</Text> : null}
      {item.requiredLevel > 1 ? <Text style={line}>{ITEM_PAGE_COPY.requiresLevel(item.requiredLevel)}</Text> : null}
      {item.skill ? <Text style={line}>{skillText(item.skill)}</Text> : null}
      <Text style={line}>{reputationText(item)}</Text>
      {item.effects.map((effect) => (
        <Text key={effect} style={{ ...line, color: tones.success }}>
          {effect}
        </Text>
      ))}
      {item.hiddenEffects > 0 ? <Text style={{ ...line, color: colors.mutedForeground }}>{hiddenEffectsText(item.hiddenEffects)}</Text> : null}
      {item.description ? <Text style={{ ...line, color: tones.caution }}>“{item.description}”</Text> : null}
      {silent ? <Text style={{ ...line, color: colors.mutedForeground }}>{ITEM_PAGE_COPY.otherNoEffect}</Text> : null}
      {item.buyPrice ? (
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground, paddingTop: spacing.xs }}>{ITEM_PAGE_COPY.vendorPrice(formatPrice(item.buyPrice))}</Text>
      ) : null}
    </View>
  );
}
