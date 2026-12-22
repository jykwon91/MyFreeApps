import clsx from "clsx";
import { WORLD_MAP_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/worldMapCopy";
import type { QuestInfo } from "@mygamingassistant/api-client/wow/types/worldMap";
import { LEVEL_BAND_TEXT_CLASS, levelBand } from "@mygamingassistant/api-client/wow/worldMap/levels";

interface QuestListProps {
  giverName: string;
  quests: readonly QuestInfo[];
  /** Colours by difficulty when set. */
  level: number | null;
}

/** The quests one giver starts, easiest first, in quest-log colours. */
export default function QuestList({ giverName, quests, level }: QuestListProps) {
  return (
    <ul aria-label={`Quests from ${giverName}`} className="space-y-0.5 text-sm">
      {quests.map((q) => (
        <li key={q.id} className={clsx(level !== null && LEVEL_BAND_TEXT_CLASS[levelBand(q.level, level)])}>
          <span className="tabular-nums">[{q.level}]</span> {q.title}
          {level !== null && q.minLevel > level && (
            <span className="text-muted-foreground">{WORLD_MAP_COPY.questFromLevel(q.minLevel)}</span>
          )}
          {q.classes.length > 0 && <span className="text-muted-foreground">{WORLD_MAP_COPY.classQuest}</span>}
        </li>
      ))}
    </ul>
  );
}
