import { Link } from "react-router-dom";
import { ExternalLink } from "lucide-react";
import InsideDungeonChip from "@/games/wow-forever/components/dungeons/quests/InsideDungeonChip";
import QuestChain from "@/games/wow-forever/components/dungeons/quests/QuestChain";
import QuestFact from "@/games/wow-forever/components/dungeons/quests/QuestFact";
import QuestGiverLine from "@/games/wow-forever/components/dungeons/quests/QuestGiverLine";
import QuestObjectiveText from "@/games/wow-forever/components/dungeons/quests/QuestObjectiveText";
import QuestFlagBadges from "@/games/wow-forever/components/dungeons/quests/QuestFlagBadges";
import QuestRewards from "@/games/wow-forever/components/dungeons/quests/QuestRewards";
import QuestSharingFact from "@/games/wow-forever/components/dungeons/quests/QuestSharingFact";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { DETAIL_LINK } from "@/games/wow-forever/components/food/detail/detailStyles";
import { FACTION_NAME } from "@mygamingassistant/api-client/wow/data/factionNames";
import { NO_SOURCE_QUEST_TAG } from "@mygamingassistant/api-client/wow/data/provenance/provenanceTags";
import { questClassesText, questLevelText, questStepText } from "@mygamingassistant/api-client/wow/lib/dungeons/describeQuest";
import { dungeonPageHref } from "@mygamingassistant/api-client/wow/lib/dungeons/dungeonHref";
import { questProvenance } from "@mygamingassistant/api-client/wow/lib/provenance/questProvenance";
import type { QuestPageResult } from "@mygamingassistant/api-client/wow/types/quests/questPageResult";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { QUEST_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/quests/questsCopy";

interface QuestDetailViewProps {
  quest: QuestPageResult;
  dungeonSlug: string | null;
}

const FOREVER_TAG = { provenance: PROVENANCE.client } as const;

/** The full detail view for a single quest: who gives it, whether it can be shared, its quest line, objectives, rewards, and a dungeon page link. */
export default function QuestDetailView({ quest, dungeonSlug }: QuestDetailViewProps) {
  const factionLabel = quest.side === FACTION.neutral ? QUEST_PAGE_COPY.bothFactions : FACTION_NAME[quest.side];
  const classesText = questClassesText(quest);
  const levelText = questLevelText(quest);
  const provenanceTag = questProvenance(quest.seenOn);
  const step = questStepText(quest);

  return (
    <div className="space-y-6" data-testid="quest-detail-view">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="text-2xl font-semibold break-words" data-testid="quest-title">
            {quest.title}
          </h1>
          <ProvenanceBadge {...provenanceTag} />
        </div>
        <p className="text-sm text-muted-foreground">
          {levelText} · {factionLabel}
          {classesText ? ` · ${classesText} only` : ""}
        </p>
        <QuestFlagBadges quest={quest} />
        <p className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
          Quest #{quest.id}
          <ProvenanceBadge {...FOREVER_TAG} />
          <span>{QUEST_PAGE_COPY.inGameFiles}</span>
        </p>
      </div>

      <div className="space-y-4">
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

        <QuestSharingFact quest={quest} seenTag={provenanceTag} />

        {step ? (
          <QuestFact label={QUEST_PAGE_COPY.chain} tag={NO_SOURCE_QUEST_TAG}>
            <QuestChain quest={quest} linked />
          </QuestFact>
        ) : null}

        {quest.objectives.length > 0 ? (
          <QuestFact label={QUEST_PAGE_COPY.objectives} tag={provenanceTag}>
            <ul className="space-y-1">
              {quest.objectives.map((o) => (
                <li
                  key={`${o.kind}-${o.name}`}
                  className="flex flex-wrap items-center gap-2 text-sm"
                  data-testid="quest-objective"
                >
                  <QuestObjectiveText objective={o} />
                  {o.insideDungeon ? <InsideDungeonChip /> : null}
                </li>
              ))}
            </ul>
          </QuestFact>
        ) : null}

        {quest.rewards.length > 0 || quest.choices.length > 0 ? (
          <QuestFact label={QUEST_PAGE_COPY.rewards} tag={provenanceTag}>
            <QuestRewards choices={quest.choices} rewards={quest.rewards} />
          </QuestFact>
        ) : null}

        {quest.enders.length > 0 ? (
          <QuestFact label={QUEST_PAGE_COPY.handIn} tag={NO_SOURCE_QUEST_TAG}>
            <p className="text-sm">{quest.enders.map((e) => e.name).join(", ")}</p>
          </QuestFact>
        ) : null}
      </div>

      {dungeonSlug !== null ? (
        <Link
          to={dungeonPageHref(dungeonSlug)}
          className={DETAIL_LINK}
          data-testid="dungeon-page-link"
        >
          <ExternalLink className="h-4 w-4" aria-hidden />
          {QUEST_PAGE_COPY.viewDungeon}
        </Link>
      ) : null}
    </div>
  );
}
