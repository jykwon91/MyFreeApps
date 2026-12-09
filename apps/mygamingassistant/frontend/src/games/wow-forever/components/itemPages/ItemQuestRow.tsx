import { npcFor } from "@mygamingassistant/api-client/wow/lib/npcs/npcSides";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import FoodDirectionsLink from "@/games/wow-forever/components/food/detail/FoodDirectionsLink";
import { ITEM_SOURCES_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemSourcesCopy";
import { placeLabel } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { questLevelText, RAID_NOTE } from "@mygamingassistant/api-client/wow/lib/itemPages/describeItem";
import { questStartSpot, questStartText } from "@mygamingassistant/api-client/wow/lib/itemPages/questStartText";
import { INSTANCE_KIND } from "@mygamingassistant/api-client/wow/types/itemPages/instanceKind";
import type { ItemQuest } from "@mygamingassistant/api-client/wow/types/itemPages/itemQuest";

/** "“The Emperor's Fall” · level 60 quest · pick up from level 54 — from …", or how it starts when no giver is on the map. */
export default function ItemQuestRow({ quest, faction }: { quest: ItemQuest; faction: PlayerFaction }) {
  const giver = npcFor(quest.givers, faction);
  const start = giver ? null : quest.start;
  const spot = giver ?? (start ? questStartSpot(start) : null);
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3">
      <div className="min-w-0 space-y-0.5">
        <p className="text-sm">
          <span className="font-medium">{ITEM_SOURCES_COPY.questTitle(quest.title)}</span>
          <span className="text-muted-foreground"> · {questLevelText(quest)}</span>
        </p>
        {giver ? (
          <p className="text-xs text-muted-foreground">
            {ITEM_SOURCES_COPY.questFrom(giver.name, placeLabel(giver))}
          </p>
        ) : null}
        {start ? <p className="text-xs text-muted-foreground">{questStartText(start)}</p> : null}
        {start?.instance?.kind === INSTANCE_KIND.raid ? <p className="text-xs text-muted-foreground">{RAID_NOTE}</p> : null}
      </div>
      {spot ? <FoodDirectionsLink spot={spot} name={giver?.name ?? (start?.spot ? start.via : start?.instance?.name) ?? quest.title} /> : null}
    </li>
  );
}
