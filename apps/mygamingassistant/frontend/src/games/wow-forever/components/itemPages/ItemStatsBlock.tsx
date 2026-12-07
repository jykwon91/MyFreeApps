import clsx from "clsx";
import ItemStatsLine from "@/games/wow-forever/components/itemPages/ItemStatsLine";
import { ITEM_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemPageCopy";
import { itemStatsBlockLines } from "@mygamingassistant/api-client/wow/lib/itemPages/itemStatsBlockLines";
import type { ClientItem } from "@mygamingassistant/api-client/wow/types/clientItem";
import type { ItemPageFacts } from "@mygamingassistant/api-client/wow/types/itemPages/itemPageFacts";

interface ItemStatsBlockProps {
  item: ClientItem;
  /** null while the item's shard loads: the bind line's place is kept so nothing moves when it arrives. */
  facts: ItemPageFacts | null;
  /** The item page shows what a vendor charges; a hover tooltip doesn't (the game's tooltip never does). */
  showVendorPrice?: boolean;
  className?: string;
  /** Drop the card's frame, so the block sits inside another card (a recipe's product). */
  bare?: boolean;
}

/** The item as its in-game tooltip shows it, from the Forever game files, in the game's line order. */
export default function ItemStatsBlock({ item, facts, showVendorPrice = true, className, bare = false }: ItemStatsBlockProps) {
  return (
    <section
      aria-label={ITEM_PAGE_COPY.statsLabel}
      className={clsx("space-y-0.5 text-sm", !bare && "rounded-xl border bg-card p-4 max-w-md", className)}
      data-testid="item-stats"
    >
      {itemStatsBlockLines(item, facts, { vendorPrice: showVendorPrice }).map((line) => (
        <ItemStatsLine key={line.key} line={line} item={item} />
      ))}
    </section>
  );
}
