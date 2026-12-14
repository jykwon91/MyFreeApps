import QuestFact from "@/games/wow-forever/components/dungeons/quests/QuestFact";
import { NO_SOURCE_QUEST_TAG } from "@mygamingassistant/api-client/wow/data/provenance/provenanceTags";
import { questSharingText } from "@mygamingassistant/api-client/wow/lib/dungeons/describeQuest";
import type { DungeonQuest } from "@mygamingassistant/api-client/wow/types/dungeons/dungeonQuest";
import type { ProvenanceTag } from "@mygamingassistant/api-client/wow/types/provenance/provenanceTag";
import { QUEST_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/quests/questsCopy";

interface QuestSharingFactProps {
  quest: Pick<DungeonQuest, "shareable" | "shareableSeen" | "chain">;
  /** The quest's "Seen in game" badge, used when the client said whether it can be shared. */
  seenTag: ProvenanceTag;
}

/** What sharing means for a group on an opened quest; nothing when no source says. */
export default function QuestSharingFact({ quest, seenTag }: QuestSharingFactProps) {
  if (quest.shareable === null) return null;
  const sharing = questSharingText(quest);
  return (
    <QuestFact label={QUEST_PAGE_COPY.sharing} tag={quest.shareableSeen ? seenTag : NO_SOURCE_QUEST_TAG}>
      <p className="text-sm" data-testid="quest-sharing-detail">
        {sharing.detail}
      </p>
    </QuestFact>
  );
}
