import { chanceText, lootKindText } from "@mygamingassistant/api-client/wow/lib/dungeons/describeDungeon";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { BossLootItem } from "@mygamingassistant/api-client/wow/types/dungeons/bossLootItem";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { DUNGEON_LOOT_ICON_SIZE, DUNGEON_TEST_IDS, DUNGEONS_MESSAGES } from "../../../constants/wowDungeons";
import ItemNameLink from "../items/ItemNameLink";
import GameIcon from "../shared/GameIcon";

interface BossLootRowProps {
  item: BossLootItem;
  icons: WowIconFile | null;
}

/** One item a boss drops: icon, name (its details open from it), what it is and its drop chance (read with "drop chance"). */
export default function BossLootRow({ item, icons }: BossLootRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const kind = lootKindText(item);
  const chance = chanceText(item.chance);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }} testID={DUNGEON_TEST_IDS.loot}>
      <GameIcon icon={icons ? itemIcon(item.id, icons) : null} kind="item" size={DUNGEON_LOOT_ICON_SIZE} />
      <View style={{ flex: 1 }}>
        <ItemNameLink detail={`${chance} ${DUNGEONS_MESSAGES.dropChance}`} itemId={item.id} name={item.name} />
        {kind ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{kind}</Text> : null}
      </View>
      <Text accessibilityElementsHidden importantForAccessibility="no" style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>
        {chance}
      </Text>
    </View>
  );
}
