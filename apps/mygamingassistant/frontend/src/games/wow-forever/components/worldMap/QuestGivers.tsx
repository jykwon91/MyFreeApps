import { useState } from "react";
import PoiRow from "@/games/wow-forever/components/worldMap/PoiRow";
import QuestList from "@/games/wow-forever/components/worldMap/QuestList";
import { WORLD_MAP_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/worldMapCopy";
import type { PlayerFaction, WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import { GROUP_HEADING } from "@mygamingassistant/api-client/wow/worldMap/describeRank";
import { QUEST_LOOKAHEAD_LEVELS } from "@mygamingassistant/api-client/wow/worldMap/levels";
import type { RankedQuestGiver } from "@mygamingassistant/api-client/wow/worldMap/worldMapModel";
import { MAP_PAGE_SIZES } from "@mygamingassistant/api-client/wow/data/worldMap/mapListPageSizes";

interface QuestGiversProps {
  data: WorldMapData;
  faction: PlayerFaction;
  level: number | null;
  givers: readonly RankedQuestGiver[];
  selectedPoiId: string | null;
  onToggle: (poiId: string) => void;
  onDirections: (poiId: string) => void;
}

/** Nearest quest givers with a quest you could take. */
export default function QuestGivers(props: QuestGiversProps) {
  const { data, faction, level, givers, selectedPoiId, onToggle, onDirections } = props;
  const [limit, setLimit] = useState(MAP_PAGE_SIZES.quests);
  const shown = givers.slice(0, limit);

  return (
    <section aria-labelledby="wm-quests" className="space-y-3">
      <h2 id="wm-quests" className="text-lg font-semibold">
        {WORLD_MAP_COPY.questsHeading}
      </h2>
      <p className="text-sm text-muted-foreground">
        {level === null && WORLD_MAP_COPY.questsNoLevel}
        {level !== null && WORLD_MAP_COPY.questsAtLevel(level, QUEST_LOOKAHEAD_LEVELS)}
      </p>
      {givers.length === 0 && <p className="text-sm text-muted-foreground">{WORLD_MAP_COPY.questsNone}</p>}
      <div className="space-y-3">
        {shown.map(({ ranked, quests }, i) => (
          <div key={ranked.poi.id} className="space-y-3">
            {(i === 0 || shown[i - 1].ranked.group !== ranked.group) && (
              <h3 className="text-sm font-semibold text-muted-foreground">{GROUP_HEADING[ranked.group]}</h3>
            )}
            <PoiRow
              ranked={ranked}
              data={data}
              faction={faction}
              heading="Quest giver"
              selected={ranked.poi.id === selectedPoiId}
              onToggle={onToggle}
              onDirections={onDirections}
            >
              <QuestList giverName={ranked.poi.name} quests={quests} level={level} />
            </PoiRow>
          </div>
        ))}
      </div>
      {givers.length > limit && (
        <button
          type="button"
          onClick={() => setLimit((n) => n + MAP_PAGE_SIZES.quests)}
          className="rounded-md border px-4 text-sm min-h-[44px] hover:bg-muted/40"
        >
          Show more quest givers
        </button>
      )}
    </section>
  );
}
