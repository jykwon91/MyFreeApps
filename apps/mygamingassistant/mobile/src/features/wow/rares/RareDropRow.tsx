import { chanceText, lootKindText } from "@mygamingassistant/api-client/wow/lib/dungeons/describeDungeon";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { BossLootItem } from "@mygamingassistant/api-client/wow/types/dungeons/bossLootItem";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { RARE_DROP_ICON_SIZE, RARES_MESSAGES } from "../../../constants/wowRares";
import ItemNameLink from "../items/ItemNameLink";
import GameIcon from "../shared/GameIcon";

interface RareDropRowProps {
  item: BossLootItem;
  icons: WowIconFile | null;
}

/** One item a rare drops: icon, name that opens the item, what it is, and the chance per kill. */
export default function RareDropRow({ item, icons }: RareDropRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const kind = lootKindText(item);
  const chance = chanceText(item.chance);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
      <GameIcon icon={icons ? itemIcon(item.id, icons) : null} kind="item" size={RARE_DROP_ICON_SIZE} />
      <View style={{ flex: 1 }}>
        <ItemNameLink itemId={item.id} name={item.name} />
        {kind ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{kind}</Text> : null}
      </View>
      <Text accessibilityLabel={RARES_MESSAGES.dropChance(chance)} style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
        {chance}
      </Text>
    </View>
  );
}
