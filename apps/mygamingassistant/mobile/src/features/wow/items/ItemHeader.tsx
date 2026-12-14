import { useWowIconFile } from "@mygamingassistant/api-client/wow/hooks/useWowIconFile";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { ItemQuality } from "@mygamingassistant/api-client/wow/data/itemSlots";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { ITEM_PAGE_ICON_SIZE, ITEM_TEST_IDS } from "../../../constants/wowItems";
import { useWowQualityColors } from "../../../hooks/useWowQualityColors";
import GameIcon from "../shared/GameIcon";

interface ItemHeaderProps {
  itemId: number;
  name: string;
  quality: ItemQuality;
  /** Under the name: "Epic · Trinket · item level 58 · requires level 52". */
  line: string;
}

/** The icon, the name in its quality colour and a line about the item. The quality is also in the line, in words. */
export default function ItemHeader({ itemId, name, quality, line }: ItemHeaderProps) {
  const { colors, spacing, fontSize } = useTheme();
  const qualityColors = useWowQualityColors();
  const icons = useWowIconFile();
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.md }} testID={ITEM_TEST_IDS.header}>
      <GameIcon icon={icons.status === "ready" ? itemIcon(itemId, icons.data) : null} kind="item" size={ITEM_PAGE_ICON_SIZE} />
      <View style={{ flex: 1, gap: spacing.xs }}>
        <Text accessibilityRole="header" style={{ fontSize: fontSize.xl, fontWeight: "600", color: qualityColors[quality] }}>
          {name}
        </Text>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{line}</Text>
      </View>
    </View>
  );
}
