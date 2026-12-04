import RecipeBuyLines from "@/games/wow-forever/components/recipeVendors/RecipeBuyLines";
import type { RouteStep } from "@mygamingassistant/api-client/wow/data/professions/professionTypes";
import { routeBuys } from "@mygamingassistant/api-client/wow/lib/recipeVendors/routeBuys";
import type { RouteBuyPlace } from "@mygamingassistant/api-client/wow/types/recipeVendors/routeBuyPlace";

interface RouteBuyLinesProps {
  step: RouteStep;
  buy: RouteBuyPlace | undefined;
}

/** A route row's "Buy from" lines; nothing when the row buys nothing or the guide has no vendor data. */
export default function RouteBuyLines({ step, buy }: RouteBuyLinesProps) {
  if (!buy) return null;
  const buys = routeBuys(step, buy);
  return buys.length ? <RecipeBuyLines buys={buys} place={buy.place} /> : null;
}
