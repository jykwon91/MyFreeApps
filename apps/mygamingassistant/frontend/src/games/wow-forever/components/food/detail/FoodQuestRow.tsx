import { npcFor } from "@mygamingassistant/api-client/wow/lib/npcs/npcSides";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import FoodDirectionsLink from "@/games/wow-forever/components/food/detail/FoodDirectionsLink";
import { placeLabel } from "@mygamingassistant/api-client/wow/food/recipeSources";
import type { QuestSource } from "@mygamingassistant/api-client/wow/types/recipeSources";

/** "“Westfall Stew” · level 11 quest — from Salma Saldean, Saldean's Farm, Westfall". */
export default function FoodQuestRow({ quest, faction }: { quest: QuestSource; faction: PlayerFaction }) {
  const giver = npcFor(quest.givers, faction);
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3">
      <div className="min-w-0 space-y-0.5">
        <p className="text-sm">
          <span className="font-medium">“{quest.title}”</span>
          <span className="text-muted-foreground"> · level {quest.level} quest</span>
        </p>
        {giver ? (
          <p className="text-xs text-muted-foreground">
            From {giver.name}, {placeLabel(giver)}
          </p>
        ) : null}
      </div>
      {giver ? <FoodDirectionsLink spot={giver} name={giver.name} /> : null}
    </li>
  );
}
