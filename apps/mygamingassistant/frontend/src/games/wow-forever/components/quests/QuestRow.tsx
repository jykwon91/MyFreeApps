import { Link } from "react-router-dom";
import { QUESTS_COPY } from "@mygamingassistant/api-client/wow/data/quests/questsCopy";
import { questRowMeta } from "@mygamingassistant/api-client/wow/lib/quests/questRowMeta";
import { questPageHref } from "@mygamingassistant/api-client/wow/lib/quests/questPageHref";
import type { QuestIndexEntry } from "@mygamingassistant/api-client/wow/types/quests/questIndexEntry";

interface QuestRowProps {
  quest: QuestIndexEntry;
  seenIds: ReadonlySet<number>;
  zoneName: string | null;
}

/** One quest in the quest list: name (or "Quest #id"), level, zone and faction. */
export default function QuestRow({ quest, seenIds, zoneName }: QuestRowProps) {
  const title = quest.name ?? `Quest #${quest.id}`;
  const meta = questRowMeta(quest, zoneName);
  const isSeen = seenIds.has(quest.id);
  return (
    <li data-testid="quest-row" data-quest-id={quest.id}>
      <Link
        to={questPageHref(quest.id)}
        className="flex min-h-[44px] items-center gap-3 px-3 py-2 hover:bg-muted/40 sm:px-4"
        state={{ from: "quests" }}
      >
        <div className="min-w-0 flex-1">
          <span className="block break-words text-sm font-medium">{title}</span>
          <span className="block text-xs text-muted-foreground">{meta}</span>
        </div>
        {isSeen ? (
          <span className="shrink-0 rounded border px-1.5 py-0.5 text-xs text-muted-foreground" aria-label={QUESTS_COPY.seenInGame}>
            Seen
          </span>
        ) : null}
        {quest.isNew ? (
          <span className="shrink-0 rounded border border-primary/30 px-1.5 py-0.5 text-xs text-primary" aria-label={QUESTS_COPY.newInForever}>
            New
          </span>
        ) : null}
      </Link>
    </li>
  );
}
