import clsx from "clsx";
import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import PreBisBuy from "@/games/wow-forever/components/preBis/PreBisBuy";
import PreBisWayLine from "@/games/wow-forever/components/preBis/PreBisWayLine";
import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import { QUALITY_TEXT_CLASSES } from "@mygamingassistant/api-client/wow/data/itemQualityStyles";
import { isAuctionable } from "@mygamingassistant/api-client/wow/lib/itemPages/auctionable";
import type { PreBisChoice } from "@mygamingassistant/api-client/wow/types/preBis/preBisChoice";
import type { PreBisPlan } from "@mygamingassistant/api-client/wow/types/preBis/preBisPlan";

/** An item with every way to get it. */
export default function PreBisChoiceView({ choice, plan }: { choice: PreBisChoice; plan: PreBisPlan }) {
  const { item } = choice.ranked;
  const buyable = isAuctionable(choice.bind);
  return (
    <div className="space-y-2 text-sm text-muted-foreground">
      <ItemNameLink itemId={item.id} name={item.name} item={item} className={clsx("font-medium", QUALITY_TEXT_CLASSES[item.quality])} withIcon />
      {choice.ways.length === 0 ? <p>{PRE_BIS_COPY.noWayKnown}</p> : null}
      {choice.ways.map((way, index) => (
        <PreBisWayLine key={`${way.kind}-${index}`} way={way} plan={plan} itemId={item.id} buyable={buyable} />
      ))}
      <PreBisBuy itemId={item.id} bind={choice.bind} />
    </div>
  );
}
