import CraftLineCost from "@/games/wow-forever/components/crafting/CraftLineCost";
import CraftMatItem from "@/games/wow-forever/components/crafting/CraftMatItem";
import type { CraftPlace } from "@mygamingassistant/api-client/wow/types/craftPlace";
import { SHOPPING_TEXT } from "@mygamingassistant/api-client/wow/data/professions/crafting/shoppingText";
import type { ShoppingLine } from "@mygamingassistant/api-client/wow/types/crafting";

interface CraftShoppingLinesProps {
  title: string;
  lines: readonly ShoppingLine[];
  place: CraftPlace;
  professionLabel: string;
  /** Copper for the whole line; undefined = no auction price. Absent when there are no prices at all. */
  costOf?: (line: ShoppingLine) => number | undefined;
}

/** One group of the shopping list: count and item, the easiest way to get it under each; two columns on wide screens. */
export default function CraftShoppingLines({ title, lines, place, professionLabel, costOf }: CraftShoppingLinesProps) {
  if (!lines.length) return null;
  return (
    <div className="space-y-1">
      <p className="text-sm font-medium">{title}</p>
      <ul className="grid gap-x-6 sm:grid-cols-2 text-sm">
        {lines.map((l) => (
          <CraftMatItem
            key={l.id}
            itemId={l.id}
            label={
              <>
                <span className="tabular-nums font-medium">{l.count}</span> {l.name}
                {costOf ? <CraftLineCost cost={costOf(l)} /> : null}
                {l.buyNote ? <span className="text-muted-foreground" data-testid="buy-note">{SHOPPING_TEXT.buyNote(l.buyNote)}</span> : null}
              </>
            }
            place={place}
            professionLabel={professionLabel}
          />
        ))}
      </ul>
    </div>
  );
}
