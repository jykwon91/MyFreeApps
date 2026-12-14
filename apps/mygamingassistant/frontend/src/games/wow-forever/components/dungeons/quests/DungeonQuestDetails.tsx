import { Link } from "react-router-dom";
import { ExternalLink } from "lucide-react";
import InsideDungeonChip from "@/games/wow-forever/components/dungeons/quests/InsideDungeonChip";
import QuestChain from "@/games/wow-forever/components/dungeons/quests/QuestChain";
import QuestFact from "@/games/wow-forever/components/dungeons/quests/QuestFact";
import QuestGiverLine from "@/games/wow-forever/components/dungeons/quests/QuestGiverLine";
import QuestObjectiveText from "@/games/wow-forever/components/dungeons/quests/QuestObjectiveText";
import QuestRewards from "@/games/wow-forever/components/dungeons/quests/QuestRewards";
import QuestSharingFact from "@/games/wow-forever/components/dungeons/quests/QuestSharingFact";
import { DETAIL_LINK } from "@/games/wow-forever/components/food/detail/detailStyles";
import { QUEST_CHAIN_AFTER_SHOWN } from "@mygamingassistant/api-client/wow/data/dungeons/dungeonPageConfig";
import { NO_SOURCE_QUEST_TAG } from "@mygamingassistant/api-client/wow/data/provenance/provenanceTags";
import { questStepText } from "@mygamingassistant/api-client/wow/lib/dungeons/describeQuest";
import { questProvenance } from "@mygamingassistant/api-client/wow/lib/provenance/questProvenance";
import { questPageHref } from "@mygamingassistant/api-client/wow/lib/quests/questPageHref";
import type { DungeonQuest } from "@mygamingassistant/api-client/wow/types/dungeons/dungeonQuest";
import { QUEST_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/quests/questsCopy";

/** An opened quest: who gives it, whether it can be shared, its quest line, what to do, what you get and who takes it back. */
export default function DungeonQuestDetails({ quest, id }: { quest: DungeonQuest; id: string }) {
  const tag = questProvenance(quest.seenOn);
  const step = questStepText(quest);
  return (
    <div id={id} className="space-y-3 pb-3 pl-1" data-testid="dungeon-quest-details">
      <QuestFact label={QUEST_PAGE_COPY.given} tag={NO_SOURCE_QUEST_TAG}>
        {quest.givers.length > 0 ? (
          <ul className="space-y-1">
            {quest.givers.map((g) => (
              <QuestGiverLine key={`${g.kind}-${g.name}`} giver={g} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{QUEST_PAGE_COPY.noGiver}</p>
        )}
      </QuestFact>
      <QuestSharingFact quest={quest} seenTag={tag} />
      {step ? (
        <QuestFact label={QUEST_PAGE_COPY.chain} tag={NO_SOURCE_QUEST_TAG}>
          <QuestChain quest={quest} linked={false} afterShown={QUEST_CHAIN_AFTER_SHOWN} />
        </QuestFact>
      ) : null}
      {quest.objectives.length > 0 ? (
        <QuestFact label={QUEST_PAGE_COPY.objectives} tag={tag}>
          <ul className="space-y-1">
            {quest.objectives.map((o) => (
              <li
                key={`${o.kind}-${o.name}`}
                className="flex flex-wrap items-center gap-2 text-sm"
                data-testid="quest-objective"
                data-inside={o.insideDungeon}
              >
                <QuestObjectiveText objective={o} />
                {o.insideDungeon ? <InsideDungeonChip /> : null}
              </li>
            ))}
          </ul>
        </QuestFact>
      ) : null}
      {quest.rewards.length > 0 || quest.choices.length > 0 ? (
        <QuestFact label={QUEST_PAGE_COPY.rewards} tag={tag}>
          <QuestRewards choices={quest.choices} rewards={quest.rewards} />
        </QuestFact>
      ) : null}
      {quest.enders.length > 0 ? (
        <QuestFact label={QUEST_PAGE_COPY.handIn} tag={NO_SOURCE_QUEST_TAG}>
          <p className="text-sm">{quest.enders.map((e) => e.name).join(", ")}</p>
        </QuestFact>
      ) : null}
      <Link to={questPageHref(quest.id)} className={DETAIL_LINK} data-testid="view-quest-link">
        <ExternalLink className="h-4 w-4" aria-hidden />
        View full quest details
      </Link>
    </div>
  );
}
