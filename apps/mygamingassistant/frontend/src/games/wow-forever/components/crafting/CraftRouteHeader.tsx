import CraftRouteBadge from "@/games/wow-forever/components/crafting/CraftRouteBadge";
import SegmentedToggle from "@/games/wow-forever/components/shared/SegmentedToggle";
import { routeBasisText, routeTotalText } from "@mygamingassistant/api-client/wow/lib/professions/routeCostText";
import { MIN_PRODUCT_LISTINGS } from "@mygamingassistant/api-client/wow/data/auctionHouse/reagentDemandRules";
import { CRAFT_PROFIT_COPY, CRAFT_ROUTE_MODE_OPTIONS } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftRouteModeOptions";
import { CRAFT_ROUTE_MODE, type CraftRouteMode } from "@mygamingassistant/api-client/wow/types/craftRouteMode";

interface CraftRouteHeaderProps {
  /** The route shown. */
  shown: CraftRouteMode;
  /** The route asked for (Most profit can fall back to Cheapest while there's nothing to sell yet). */
  mode: CraftRouteMode;
  onMode: (mode: CraftRouteMode) => void;
  /** The profession makes items to sell, so Most profit is on offer. */
  canProfit: boolean;
  /** Something has a price, so there's a cost to show. */
  hasCosts: boolean;
  /** Materials priced without you typing: auction prices and ones worked out from them. */
  autoPriced: number;
  materials: number;
  overridden: number;
  total: number;
  /** Skill the total gets you to. */
  reach: number;
  unknown: boolean;
  /** The total stops at a "pick what you can get" row rather than a missing price. */
  stopsAtChoice: boolean;
}

/** Which route is showing, the choice of route, and what it should cost (or net) from here. */
export default function CraftRouteHeader({
  shown,
  mode,
  onMode,
  canProfit,
  hasCosts,
  autoPriced,
  materials,
  overridden,
  total,
  reach,
  unknown,
  stopsAtChoice,
}: CraftRouteHeaderProps) {
  const options = canProfit ? CRAFT_ROUTE_MODE_OPTIONS : CRAFT_ROUTE_MODE_OPTIONS.filter((o) => o.id !== CRAFT_ROUTE_MODE.profit);
  const profit = shown === CRAFT_ROUTE_MODE.profit;
  return (
    <div className="space-y-1" data-testid="craft-route-header">
      <div className="flex flex-wrap items-center gap-3" aria-live="polite">
        <CraftRouteBadge shown={shown} />
        {hasCosts ? <span className="text-sm">{routeTotalText(total, reach, unknown, stopsAtChoice, profit)}</span> : null}
      </div>
      {hasCosts ? (
        <SegmentedToggle label="Route" options={options} value={mode} onChange={onMode} className="flex w-full sm:w-auto [&>button]:flex-1" />
      ) : null}
      {hasCosts ? <p className="text-xs text-muted-foreground">{routeBasisText(autoPriced, materials, overridden)}</p> : null}
      {profit ? <p className="text-xs text-muted-foreground">{CRAFT_PROFIT_COPY.rule(MIN_PRODUCT_LISTINGS)}</p> : null}
    </div>
  );
}
