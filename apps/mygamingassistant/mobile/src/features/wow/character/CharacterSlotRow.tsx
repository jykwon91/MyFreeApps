import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { characterItemQuality } from "@mygamingassistant/api-client/wow/lib/character/characterItemQuality";
import { characterSlotLine } from "@mygamingassistant/api-client/wow/lib/character/characterSlotLine";
import type { CharacterItem } from "@mygamingassistant/api-client/wow/types/character/characterItem";
import type { WowIcon } from "@mygamingassistant/api-client/wow/types/icons/wowIcon";
import { Chip, useTheme } from "@platform/mobile";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { CHARACTER_CHEVRON_SIZE, CHARACTER_ITEM_ICON_SIZE, CHARACTER_TEST_IDS } from "../../../constants/wowCharacter";
import { useWowQualityColors } from "../../../hooks/useWowQualityColors";
import { useWowToneColors } from "../../../hooks/useWowToneColors";
import { characterSlotLabel } from "../../../utils/characterSlotLabel";
import GameIcon from "../shared/GameIcon";
import CharacterItemDetails from "./CharacterItemDetails";

interface CharacterSlotRowProps {
  slot: string;
  item: CharacterItem;
  /** Null until the icon map is here, or when it has no picture of the item. */
  icon: WowIcon | null;
}

/** One worn item with the stats it rolled; a tap opens the rest of its tooltip in place. */
export default function CharacterSlotRow({ slot, item, icon }: CharacterSlotRowProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const qualityColors = useWowQualityColors();
  const tones = useWowToneColors();
  const [isOpen, setIsOpen] = useState(false);
  const Chevron = isOpen ? ChevronUp : ChevronDown;
  const small = { fontSize: fontSize.xs, color: colors.mutedForeground };
  return (
    <View style={{ borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card, overflow: "hidden" }} testID={CHARACTER_TEST_IDS.slot}>
      <Pressable
        accessibilityLabel={characterSlotLabel(slot, item)}
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
        onPress={() => setIsOpen(!isOpen)}
        style={({ pressed }) => ({ flexDirection: "row", gap: spacing.md, padding: spacing.md, backgroundColor: pressed ? colors.muted : undefined })}
      >
        <GameIcon icon={icon} kind="item" size={CHARACTER_ITEM_ICON_SIZE} />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: qualityColors[characterItemQuality(item.quality)] }}>{item.name}</Text>
          <Text style={small}>{characterSlotLine(slot, item.item_level)}</Text>
          {item.stats.length > 0 ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: spacing.sm }}>
              {item.stats.map((stat, index) => (
                <Text key={`${index}-${stat.text}`} style={{ fontSize: fontSize.sm, color: stat.equip_bonus ? tones.success : colors.foreground }}>
                  {stat.text}
                </Text>
              ))}
            </View>
          ) : null}
          {item.durability_low ? <Chip label={CHARACTER_COPY.repairSoon} tone="warning" /> : null}
        </View>
        <Chevron color={colors.mutedForeground} size={CHARACTER_CHEVRON_SIZE} />
      </Pressable>
      {isOpen ? <CharacterItemDetails item={item} /> : null}
    </View>
  );
}
