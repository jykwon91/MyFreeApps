import { rewardCountText } from "@mygamingassistant/api-client/wow/lib/dungeons/describeQuest";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import type { QuestReward } from "@mygamingassistant/api-client/wow/types/dungeons/questReward";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import { QUEST_REWARD_ICON_SIZE, QUEST_TEST_IDS } from "../../../constants/wowQuests";
import ItemNameLink from "../items/ItemNameLink";
import GameIcon from "../shared/GameIcon";

interface QuestRewardRowProps {
  reward: QuestReward;
  icons: WowIconFile | null;
}

/** One reward item: its icon, its name (the item's details open from it) and how many. */
export default function QuestRewardRow({ reward, icons }: QuestRewardRowProps) {
  const { spacing } = useTheme();
  const count = rewardCountText(reward.count);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }} testID={QUEST_TEST_IDS.reward}>
      <GameIcon icon={icons ? itemIcon(reward.id, icons) : null} size={QUEST_REWARD_ICON_SIZE} />
      <View style={{ flexShrink: 1 }}>
        <ItemNameLink fullName={reward.name} itemId={reward.id} name={count ? `${reward.name} ${count}` : reward.name} />
      </View>
    </View>
  );
}
