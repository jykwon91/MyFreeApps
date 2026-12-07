import clsx from "clsx";
import ItemBindLine from "@/games/wow-forever/components/itemPages/ItemBindLine";
import { formatPrice } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { ITEM_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemPageCopy";
import { EQUIP_TEXT } from "@mygamingassistant/api-client/wow/data/itemPages/itemTooltipStyles";
import { QUALITY_TEXT_CLASSES } from "@mygamingassistant/api-client/wow/data/itemQualityStyles";
import { SLOT_LABELS } from "@mygamingassistant/api-client/wow/data/itemSlots";
import { decodeItemFacts } from "@mygamingassistant/api-client/wow/lib/itemPages/decodeItemFacts";
import { hiddenEffectsText, reputationText, skillText } from "@mygamingassistant/api-client/wow/lib/itemPages/otherItemText";
import type { OtherItem } from "@mygamingassistant/api-client/wow/types/itemPages/otherItem";

interface OtherItemBlockProps {
  item: OtherItem;
  /** The item page shows what a vendor charges; a hover tooltip doesn't. */
  showVendorPrice?: boolean;
  className?: string;
}

/** A reward item that isn't gear, as its in-game tooltip words it: what it does, then its flavor text. */
export default function OtherItemBlock({ item, showVendorPrice = false, className }: OtherItemBlockProps) {
  const silent = item.effects.length === 0 && item.hiddenEffects === 0 && !item.description;
  return (
    <section
      aria-label={ITEM_PAGE_COPY.otherDescriptionLabel}
      className={clsx("max-w-md space-y-0.5 rounded-xl border bg-card p-4 text-sm", className)}
      data-testid="other-item"
    >
      <p className={`font-semibold ${QUALITY_TEXT_CLASSES[item.quality]}`}>{item.name}</p>
      <ItemBindLine facts={decodeItemFacts({ bind: item.bind ?? undefined })} />
      {item.slot ? <p>{SLOT_LABELS[item.slot]}</p> : null}
      {item.armor ? <p>{item.armor} Armor</p> : null}
      {item.requiredLevel > 1 ? <p>Requires Level {item.requiredLevel}</p> : null}
      {item.skill ? <p>{skillText(item.skill)}</p> : null}
      <p>{reputationText(item)}</p>
      {item.effects.map((line) => (
        <p key={line} className={EQUIP_TEXT}>
          {line}
        </p>
      ))}
      {item.hiddenEffects > 0 ? <p className="text-muted-foreground">{hiddenEffectsText(item.hiddenEffects)}</p> : null}
      {item.description ? <p className="text-amber-700 dark:text-amber-300">"{item.description}"</p> : null}
      {silent ? <p className="text-muted-foreground">{ITEM_PAGE_COPY.otherNoEffect}</p> : null}
      {showVendorPrice && item.buyPrice ? (
        <p className="pt-1 text-xs text-muted-foreground">{ITEM_PAGE_COPY.vendorPrice(formatPrice(item.buyPrice))}</p>
      ) : null}
    </section>
  );
}
