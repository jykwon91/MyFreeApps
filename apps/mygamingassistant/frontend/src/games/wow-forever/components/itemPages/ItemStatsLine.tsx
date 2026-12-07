import { Skeleton } from "@platform/ui";
import { QUALITY_TEXT_CLASSES } from "@mygamingassistant/api-client/wow/data/itemQualityStyles";
import { EQUIP_TEXT } from "@mygamingassistant/api-client/wow/data/itemPages/itemTooltipStyles";
import type { ClientItem } from "@mygamingassistant/api-client/wow/types/clientItem";
import { ITEM_STATS_LINE, type ItemStatsBlockLine } from "@mygamingassistant/api-client/wow/types/itemPages/itemStatsBlockLine";

/** One line of the tooltip block, in the style the game prints its kind. */
export default function ItemStatsLine({ line, item }: { line: ItemStatsBlockLine; item: ClientItem }) {
  switch (line.kind) {
    case ITEM_STATS_LINE.name:
      return <p className={`font-semibold ${QUALITY_TEXT_CLASSES[item.quality]}`}>{line.text}</p>;
    case ITEM_STATS_LINE.bindPending:
      return (
        <div aria-hidden className="flex h-5 items-center" data-testid="item-stats-bind-loading">
          <Skeleton className="h-3 w-32" />
        </div>
      );
    case ITEM_STATS_LINE.slot:
      return (
        <p className="flex justify-between gap-3">
          <span>{line.text}</span>
          {line.right ? <span>{line.right}</span> : null}
        </p>
      );
    case ITEM_STATS_LINE.muted:
      return <p className="text-muted-foreground">{line.text}</p>;
    case ITEM_STATS_LINE.equip:
      return <p className={EQUIP_TEXT}>{line.text}</p>;
    case ITEM_STATS_LINE.itemLevel:
      return <p className="text-amber-700 dark:text-amber-300">{line.text}</p>;
    case ITEM_STATS_LINE.vendorPrice:
      return <p className="pt-1 text-xs text-muted-foreground">{line.text}</p>;
    case ITEM_STATS_LINE.plain:
      return <p>{line.text}</p>;
  }
}
