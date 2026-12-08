import QuestRewardRow from "@/games/wow-forever/components/dungeons/quests/QuestRewardRow";
import type { QuestReward } from "@mygamingassistant/api-client/wow/types/dungeons/questReward";
import { QUEST_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/quests/questsCopy";

interface QuestRewardsProps {
  choices: readonly QuestReward[];
  rewards: readonly QuestReward[];
}

/** "Choose one of" and "You also get" (or "You get" when there's nothing to choose). */
export default function QuestRewards({ choices, rewards }: QuestRewardsProps) {
  return (
    <div className="space-y-1">
      {choices.length > 0 ? (
        <>
          <p className="text-xs text-muted-foreground">{QUEST_PAGE_COPY.chooseOne}</p>
          <ul className="divide-y">
            {choices.map((r) => (
              <QuestRewardRow key={r.id} reward={r} />
            ))}
          </ul>
        </>
      ) : null}
      {rewards.length > 0 ? (
        <>
          <p className="text-xs text-muted-foreground">{choices.length > 0 ? QUEST_PAGE_COPY.alsoGet : QUEST_PAGE_COPY.youGet}</p>
          <ul className="divide-y">
            {rewards.map((r) => (
              <QuestRewardRow key={r.id} reward={r} />
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}
