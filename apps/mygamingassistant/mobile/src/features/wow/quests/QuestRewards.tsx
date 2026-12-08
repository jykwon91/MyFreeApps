import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import type { QuestReward } from "@mygamingassistant/api-client/wow/types/dungeons/questReward";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { QUESTS_MESSAGES } from "../../../constants/wowQuests";
import QuestRewardRow from "./QuestRewardRow";

interface QuestRewardsProps {
  choices: readonly QuestReward[];
  rewards: readonly QuestReward[];
  icons: WowIconFile | null;
}

/** "Choose one of" and "You also get" (or "You get" when there's nothing to choose). */
export default function QuestRewards({ choices, rewards, icons }: QuestRewardsProps) {
  const { colors, fontSize } = useTheme();
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View>
      {choices.length > 0 ? (
        <>
          <Text style={muted}>{QUESTS_MESSAGES.chooseOne}</Text>
          {choices.map((reward) => (
            <QuestRewardRow icons={icons} key={reward.id} reward={reward} />
          ))}
        </>
      ) : null}
      {rewards.length > 0 ? (
        <>
          <Text style={muted}>{choices.length > 0 ? QUESTS_MESSAGES.alsoGet : QUESTS_MESSAGES.youGet}</Text>
          {rewards.map((reward) => (
            <QuestRewardRow icons={icons} key={reward.id} reward={reward} />
          ))}
        </>
      ) : null}
    </View>
  );
}
