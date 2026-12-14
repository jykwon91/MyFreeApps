import { rewardCountText } from "@mygamingassistant/api-client/wow/lib/dungeons/describeQuest";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import type { QuestReward } from "@mygamingassistant/api-client/wow/types/dungeons/questReward";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { QUEST_REWARD_ICON_SIZE, QUEST_TEST_IDS } from "../../../constants/wowQuests";
import ItemNameLink from "../items/ItemNameLink";
import GameIcon from "../shared/GameIcon";

interface QuestRewardRowProps {
  reward: QuestReward;
  icons: WowIconFile | null;
}

/** One reward item: its icon, its name (the item's details open from it) and, muted beside it, how many (spoken with the name). */
export default function QuestRewardRow({ reward, icons }: QuestRewardRowProps) {
  const { colors, fontSize, spacing } = useTheme();
  const count = rewardCountText(reward.count);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }} testID={QUEST_TEST_IDS.reward}>
      <GameIcon icon={icons ? itemIcon(reward.id, icons) : null} kind="item" size={QUEST_REWARD_ICON_SIZE} />
      <View style={{ flexShrink: 1 }}>
        <ItemNameLink detail={count} itemId={reward.id} name={reward.name} />
      </View>
      {count ? (
        <Text accessibilityElementsHidden importantForAccessibility="no" style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
          {count}
        </Text>
      ) : null}
    </View>
  );
}
