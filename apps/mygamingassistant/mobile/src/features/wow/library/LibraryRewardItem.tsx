import { SLOT_LABELS } from "@mygamingassistant/api-client/wow/data/itemSlots";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import type { LibraryRewardItem as RewardItem } from "@mygamingassistant/api-client/wow/types/library/libraryRewardItem";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { LIBRARY_MESSAGES, LIBRARY_REWARD_ICON_SIZE } from "../../../constants/wowLibrary";
import ItemNameLink from "../items/ItemNameLink";
import GameIcon from "../shared/GameIcon";

interface LibraryRewardItemProps {
  item: RewardItem;
  icons: WowIconFile | null;
}

/** One reward: its icon, its name (the details sheet opens from it) with a count when more than one, and the slot it goes in. */
export default function LibraryRewardItem({ item, icons }: LibraryRewardItemProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
      <GameIcon icon={icons ? itemIcon(item.id, icons) : null} kind="item" size={LIBRARY_REWARD_ICON_SIZE} />
      <View style={{ flexShrink: 1 }}>
        <ItemNameLink fullName={item.name} itemId={item.id} name={LIBRARY_MESSAGES.rewardItem(item.name, item.count)} />
        {item.slot ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{SLOT_LABELS[item.slot]}</Text> : null}
      </View>
    </View>
  );
}
