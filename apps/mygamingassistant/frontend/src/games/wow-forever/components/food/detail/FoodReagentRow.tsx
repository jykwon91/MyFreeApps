import ItemIcon from "@/games/wow-forever/components/shared/ItemIcon";
import AuctionPriceTag from "@/games/wow-forever/components/prices/AuctionPriceTag";
import FoodSourceList from "@/games/wow-forever/components/food/detail/FoodSourceList";
import { reagentSourcesFor } from "@mygamingassistant/api-client/wow/data/food/recipeSourceData";
import { hasSources, unknownSource } from "@mygamingassistant/api-client/wow/food/recipeSources";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import type { FoodReagent } from "@mygamingassistant/api-client/wow/types/food";

interface FoodReagentRowProps {
  reagent: FoodReagent;
  faction: PlayerFaction;
  zoneId: number | null;
  /** The player's level, to rank the mobs they can farm first. Null = not set. */
  level: number | null;
}

/** "1× Stringy Vulture Meat", its auction price, and where to get it. */
export default function FoodReagentRow({ reagent, faction, zoneId, level }: FoodReagentRowProps) {
  const sources = reagentSourcesFor(reagent.id);
  return (
    <li className="space-y-2 border-t pt-3 first:border-t-0 first:pt-0">
      <h3 className="text-sm font-semibold">
        {reagent.count}× <ItemIcon itemId={reagent.id} />
        {reagent.name}
        <AuctionPriceTag itemId={reagent.id} count={reagent.count} />
      </h3>
      {hasSources(sources) ? (
        <FoodSourceList sources={sources} faction={faction} zoneId={zoneId} level={level} preferEasySources />
      ) : (
        <p className="text-sm text-muted-foreground">{unknownSource(reagent.id, "it")}</p>
      )}
    </li>
  );
}
