import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import { CRAFT_PROFIT_COPY } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftRouteModeOptions";
import { rowProfit } from "@mygamingassistant/api-client/wow/lib/professions/rowProfit";
import type { RowSale } from "@mygamingassistant/api-client/wow/types/auctionHouse/rowSale";
import type { ResolvedCraftStep } from "@mygamingassistant/api-client/wow/types/crafting";

/** A Most profit row's money: what the materials cost, what the made items sell for after the house's cut, and the net (profit green, cost plain). */
export default function CraftRowProfit({ entry, sale }: { entry: Pick<ResolvedCraftStep, "recipe" | "crafts">; sale: RowSale }) {
  const { recipe } = entry;
  const { made, materialsText, sellsText, netText, isProfit, note } = rowProfit(entry, sale);
  return (
    <div className="space-y-1 text-sm" data-testid="craft-row-profit">
      {recipe.creates ? (
        <p className="flex flex-wrap items-center gap-1">
          <span className="text-muted-foreground">Makes {made}</span>
          <ItemNameLink itemId={recipe.creates.id} name={recipe.creates.name} withIcon className="inline-flex items-center gap-1.5 font-medium" />
        </p>
      ) : null}
      <dl className="flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
        <div className="flex gap-1">
          <dt className="text-muted-foreground">{CRAFT_PROFIT_COPY.materials}</dt>
          <dd>{materialsText}</dd>
        </div>
        <div className="flex gap-1">
          <dt className="text-muted-foreground">{CRAFT_PROFIT_COPY.sells}</dt>
          <dd>{sellsText}</dd>
        </div>
        <div className="flex gap-1 font-medium">
          <dt className="text-muted-foreground">{CRAFT_PROFIT_COPY.net}</dt>
          <dd className={isProfit ? "text-green-700 dark:text-green-400" : undefined} data-testid="craft-row-net">
            {netText}
          </dd>
        </div>
      </dl>
      {note ? <p className="text-xs text-muted-foreground">{note}</p> : null}
    </div>
  );
}
