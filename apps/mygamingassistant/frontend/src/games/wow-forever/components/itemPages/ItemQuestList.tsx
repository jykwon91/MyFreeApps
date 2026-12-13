import ItemQuestRow from "@/games/wow-forever/components/itemPages/ItemQuestRow";
import { ITEM_SOURCES_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemSourcesCopy";
import type { ItemQuest } from "@mygamingassistant/api-client/wow/types/itemPages/itemQuest";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

interface ItemQuestListProps {
  quests: readonly ItemQuest[];
  /** The player's side, whose quest givers are named. */
  faction: PlayerFaction;
  /** Set when these are quests only the other faction gets. */
  otherFaction: PlayerFaction | null;
}

export default function ItemQuestList({ quests, faction, otherFaction }: ItemQuestListProps) {
  return (
    <div className="space-y-2">
      {otherFaction ? <p className="text-xs text-muted-foreground">{ITEM_SOURCES_COPY.factionOnly(otherFaction)}</p> : null}
      <ul className="space-y-2">
        {quests.map((q) => (
          <ItemQuestRow key={q.id} quest={q} faction={otherFaction ?? faction} />
        ))}
      </ul>
    </div>
  );
}
