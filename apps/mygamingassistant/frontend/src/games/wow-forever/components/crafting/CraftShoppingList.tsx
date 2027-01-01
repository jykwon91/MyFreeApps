import { useState } from "react";
import CopyButton from "@/games/wow-forever/components/worldMap/CopyButton";
import SegmentedToggle from "@/games/wow-forever/components/shared/SegmentedToggle";
import CraftMakeLines from "@/games/wow-forever/components/crafting/CraftMakeLines";
import CraftShoppingTotal from "@/games/wow-forever/components/crafting/CraftShoppingTotal";
import CraftShoppingLines from "@/games/wow-forever/components/crafting/CraftShoppingLines";
import type { CraftPlace } from "@mygamingassistant/api-client/wow/types/craftPlace";
import type { PriceBook } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { shoppingLineSource, shoppingView } from "@mygamingassistant/api-client/wow/crafting/shoppingView";
import { shoppingListText } from "@mygamingassistant/api-client/wow/crafting/shoppingList";
import { SHOPPING_TEXT } from "@mygamingassistant/api-client/wow/data/professions/crafting/shoppingText";
import { SHOPPING_SCOPE, type ShoppingScope } from "@mygamingassistant/api-client/wow/types/shopping/shoppingScope";
import type { ResolvedRouteEntry } from "@mygamingassistant/api-client/wow/types/crafting";

interface CraftShoppingListProps {
  entries: readonly ResolvedRouteEntry[];
  skill: number | null;
  place: CraftPlace;
  professionLabel: string;
  note?: string;
  /** Today's prices, once any are known. Each line then shows what it costs. */
  priceBook?: PriceBook | null;
}

/** Everything the route still needs, as one list to shop or farm from — collapsed under its top items. */
export default function CraftShoppingList({ entries, skill, place, professionLabel, note, priceBook }: CraftShoppingListProps) {
  const [scope, setScope] = useState<ShoppingScope>(SHOPPING_SCOPE.mine);
  const { list, fromSkill, end, past, top, buyOrFarm, madeByOthers, costOf } = shoppingView(entries, skill, scope, place, professionLabel, priceBook);

  return (
    <details className="rounded-xl border bg-card p-3 sm:p-4 group" id="shopping-list">
      <summary className="cursor-pointer min-h-[44px] flex flex-col justify-center">
        <span className="font-semibold">{SHOPPING_TEXT.title}</span>
        <span className="text-sm text-muted-foreground">{past ? SHOPPING_TEXT.nothingLeft : `${top}…`}</span>
      </summary>
      <div className="space-y-4 pt-3">
        <div className="flex flex-wrap items-center gap-3">
          {skill !== null ? (
            <SegmentedToggle
              label={SHOPPING_TEXT.scopeLegend}
              options={[
                { id: SHOPPING_SCOPE.mine, label: SHOPPING_TEXT.fromSkill(skill) },
                { id: SHOPPING_SCOPE.all, label: SHOPPING_TEXT.wholeRoute },
              ]}
              value={scope}
              onChange={setScope}
            />
          ) : null}
          {past ? null : <CopyButton text={shoppingListText(list, (line) => shoppingLineSource(line, place))} label={SHOPPING_TEXT.copy} title={SHOPPING_TEXT.copyTitle} />}
        </div>
        {past ? (
          <p className="text-sm">{SHOPPING_TEXT.past(end)}</p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">{SHOPPING_TEXT.hint}</p>
            <CraftShoppingLines title={SHOPPING_TEXT.buyOrFarm} lines={buyOrFarm} place={place} professionLabel={professionLabel} costOf={costOf} />
            <CraftShoppingLines title={SHOPPING_TEXT.madeByOthers} lines={madeByOthers} place={place} professionLabel={professionLabel} costOf={costOf} />
            {costOf ? <CraftShoppingTotal lines={list.buy} costOf={costOf} /> : null}
            <CraftMakeLines title={SHOPPING_TEXT.make} lines={list.make} />
            <CraftMakeLines title={SHOPPING_TEXT.smelt} lines={list.smelt} />
          </>
        )}
        <p className="text-xs text-muted-foreground">{SHOPPING_TEXT.footnote(fromSkill, note)}</p>
      </div>
    </details>
  );
}
