import clsx from "clsx";
import ItemBindLine from "@/games/wow-forever/components/itemPages/ItemBindLine";
import { QUALITY_TEXT_CLASSES } from "@mygamingassistant/api-client/wow/data/itemQualityStyles";
import { SLOT_LABELS } from "@mygamingassistant/api-client/wow/data/itemSlots";
import { formatPrice } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { formatWeapon } from "@mygamingassistant/api-client/wow/lib/describeClientItem";
import { classesText, weaponDps } from "@mygamingassistant/api-client/wow/lib/itemPages/describeItem";
import { itemStatLines } from "@mygamingassistant/api-client/wow/lib/itemPages/itemStatLines";
import type { ClientItem } from "@mygamingassistant/api-client/wow/types/clientItem";
import type { ItemPageFacts } from "@mygamingassistant/api-client/wow/types/itemPages/itemPageFacts";
import { EQUIP_TEXT } from "@mygamingassistant/api-client/wow/data/itemPages/itemTooltipStyles";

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
  const lines = itemStatLines(item);
  return (
    <section
      aria-label="Item stats"
      className={clsx("space-y-0.5 text-sm", !bare && "rounded-xl border bg-card p-4 max-w-md", className)}
      data-testid="item-stats"
    >
      <p className={`font-semibold ${QUALITY_TEXT_CLASSES[item.quality]}`}>{item.name}</p>
      <ItemBindLine facts={facts} />
      <p className="flex justify-between gap-3">
        <span>{SLOT_LABELS[item.slot]}</span>
        {item.itemType ? <span>{item.itemType}</span> : null}
      </p>
      {item.weapon && !item.damageUnknown ? (
        <>
          <p>{formatWeapon(item.weapon)}</p>
          <p>{weaponDps(item.weapon)}</p>
        </>
      ) : null}
      {item.damageUnknown ? <p className="text-muted-foreground">Damage isn't in the game files.</p> : null}
      {item.spellPowerUnknown ? <p className="text-muted-foreground">Spell power isn't in the game files.</p> : null}
      {item.armor ? <p>{item.armor} Armor</p> : null}
      {lines
        .filter((line) => !line.equip)
        .map((line) => (
          <p key={line.key}>{line.text}</p>
        ))}
      {item.randomSuffix ? <p className={EQUIP_TEXT}>&lt;Random enchantment&gt; — stats depend on its "of the …" name.</p> : null}
      {item.classes ? <p>{classesText(item.classes)}</p> : null}
      {item.requiredLevel > 0 ? <p>Requires Level {item.requiredLevel}</p> : null}
      {lines
        .filter((line) => line.equip)
        .map((line) => (
          <p key={line.key} className={EQUIP_TEXT}>
            {line.text}
          </p>
        ))}
      {item.otherEffects > 0 ? (
        <p className="text-muted-foreground">
          + {item.otherEffects} other effect{item.otherEffects === 1 ? "" : "s"} (procs, Use:) not listed here
        </p>
      ) : null}
      <p className="text-amber-700 dark:text-amber-300">Item Level {item.itemLevel}</p>
      {showVendorPrice && facts?.buyPrice ? (
        <p className="pt-1 text-xs text-muted-foreground">Vendor price: {formatPrice(facts.buyPrice)}</p>
      ) : null}
    </section>
  );
}
