import { QUALITY_LABELS } from "@mygamingassistant/api-client/wow/data/itemQualityStyles";
import { itemPageHref } from "@mygamingassistant/api-client/wow/lib/itemPages/itemPageHref";
import { characterItemDetailLines } from "@mygamingassistant/api-client/wow/lib/character/characterItemDetailLines";
import { characterItemQuality } from "@mygamingassistant/api-client/wow/lib/character/characterItemQuality";
import type { CharacterItem } from "@mygamingassistant/api-client/wow/types/character/characterItem";
import type { CharacterItemDetailKind } from "@mygamingassistant/api-client/wow/types/character/characterItemDetailKind";
import { useTheme } from "@platform/mobile";
import { Text, View, type TextStyle } from "react-native";
import { ITEM_MESSAGES } from "../../../constants/wowItems";
import { CHARACTER_TEST_IDS } from "../../../constants/wowCharacter";
import { useWowQualityColors } from "../../../hooks/useWowQualityColors";
import { useWowToneColors } from "../../../hooks/useWowToneColors";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";

/** The rest of the item's in-game tooltip, under its row: its quality in words, then Blizzard's lines. */
export default function CharacterItemDetails({ item }: { item: CharacterItem }) {
  const { colors, spacing, fontSize } = useTheme();
  const qualityColors = useWowQualityColors();
  const tones = useWowToneColors();
  const quality = characterItemQuality(item.quality);
  const styles: Readonly<Record<CharacterItemDetailKind, TextStyle>> = {
    plain: { color: colors.foreground },
    bonus: { color: tones.success },
    highlight: { color: tones.caution },
    muted: { color: colors.mutedForeground },
    flavour: { color: tones.caution, fontStyle: "italic" },
  };
  return (
    <View style={{ gap: spacing.xs, padding: spacing.md, borderTopWidth: 1, borderColor: colors.border }} testID={CHARACTER_TEST_IDS.details}>
      <Text style={{ fontSize: fontSize.sm, color: qualityColors[quality] }}>{QUALITY_LABELS[quality]}</Text>
      {characterItemDetailLines(item).map((line) => (
        <View key={line.key} style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: spacing.md }}>
          <Text style={[{ flexShrink: 1, fontSize: fontSize.sm }, styles[line.kind]]}>{line.text}</Text>
          {line.aside ? <Text style={[{ fontSize: fontSize.sm }, styles[line.kind]]}>{line.aside}</Text> : null}
        </View>
      ))}
      <WowLink href={itemPageHref(item.item_id)}>{(open) => <TextLink label={ITEM_MESSAGES.seeHowToGet} onPress={open} />}</WowLink>
    </View>
  );
}
