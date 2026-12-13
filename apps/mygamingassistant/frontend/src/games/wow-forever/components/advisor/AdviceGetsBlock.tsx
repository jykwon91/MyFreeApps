import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import ItemTooltipContent from "@/games/wow-forever/components/itemPages/ItemTooltipContent";
import { ADVICE_LINK_CLASS } from "@/games/wow-forever/components/advisor/adviceStyles";
import type { AdviceGets } from "@mygamingassistant/api-client/wow/types/advisor/adviceGets";

/** The item the card is about, with its stats and effect text as the game shows them. */
export default function AdviceGetsBlock({ gets }: { gets: AdviceGets }) {
  return (
    <div data-testid="advice-gets" className="space-y-1">
      <p>
        <span className="font-medium mr-2">{gets.label}:</span>
        <ItemNameLink itemId={gets.itemId} name={gets.name} item={gets.item} withIcon className={ADVICE_LINK_CLASS} />
      </p>
      <ItemTooltipContent itemId={gets.itemId} item={gets.item} />
    </div>
  );
}
