import { formatPrice } from "../../crafting/matPrices";
import { ITEM_PAGE_COPY } from "../../data/itemPages/itemPageCopy";
import { SLOT_LABELS } from "../../data/itemSlots";
import type { ClientItem } from "../../types/clientItem";
import type { ItemPageFacts } from "../../types/itemPages/itemPageFacts";
import { ITEM_STATS_LINE, type ItemStatsBlockLine } from "../../types/itemPages/itemStatsBlockLine";
import { formatWeapon } from "../describeClientItem";
import { bindText, classesText, weaponDps } from "./describeItem";
import { itemStatLines } from "./itemStatLines";

interface ItemStatsBlockOptions {
  /** The item page shows what a vendor charges; a hover tooltip doesn't (the game's tooltip never does). */
  vendorPrice: boolean;
}

/**
 * The item as its in-game tooltip prints it, line by line in the game's order, so the website and the phone keep it.
 * `facts` is null while the item's shard loads: the bind line's place is kept so nothing moves when it arrives.
 */
export function itemStatsBlockLines(item: ClientItem, facts: ItemPageFacts | null, { vendorPrice }: ItemStatsBlockOptions): ItemStatsBlockLine[] {
  const stats = itemStatLines(item);
  const lines: ItemStatsBlockLine[] = [{ key: "name", kind: ITEM_STATS_LINE.name, text: item.name }];
  if (facts === null) lines.push({ key: "bind-pending", kind: ITEM_STATS_LINE.bindPending, text: "" });
  else if (facts.bind !== null) lines.push({ key: "bind", kind: ITEM_STATS_LINE.plain, text: bindText(facts.bind) });
  lines.push({ key: "slot", kind: ITEM_STATS_LINE.slot, text: SLOT_LABELS[item.slot], right: item.itemType ?? undefined });
  if (item.weapon && !item.damageUnknown) {
    lines.push({ key: "weapon", kind: ITEM_STATS_LINE.plain, text: formatWeapon(item.weapon) });
    lines.push({ key: "dps", kind: ITEM_STATS_LINE.plain, text: weaponDps(item.weapon) });
  }
  if (item.damageUnknown) lines.push({ key: "damage-unknown", kind: ITEM_STATS_LINE.muted, text: ITEM_PAGE_COPY.damageUnknown });
  if (item.spellPowerUnknown) lines.push({ key: "spell-power-unknown", kind: ITEM_STATS_LINE.muted, text: ITEM_PAGE_COPY.spellPowerUnknown });
  if (item.armor) lines.push({ key: "armor", kind: ITEM_STATS_LINE.plain, text: `${item.armor} Armor` });
  for (const line of stats.filter((each) => !each.equip)) lines.push({ key: line.key, kind: ITEM_STATS_LINE.plain, text: line.text });
  if (item.randomSuffix) lines.push({ key: "random-suffix", kind: ITEM_STATS_LINE.equip, text: ITEM_PAGE_COPY.randomEnchantment });
  if (item.classes) lines.push({ key: "classes", kind: ITEM_STATS_LINE.plain, text: classesText(item.classes) });
  if (item.requiredLevel > 0) lines.push({ key: "required-level", kind: ITEM_STATS_LINE.plain, text: ITEM_PAGE_COPY.requiresLevel(item.requiredLevel) });
  for (const line of stats.filter((each) => each.equip)) lines.push({ key: line.key, kind: ITEM_STATS_LINE.equip, text: line.text });
  if (item.otherEffects > 0) lines.push({ key: "other-effects", kind: ITEM_STATS_LINE.muted, text: ITEM_PAGE_COPY.otherEffects(item.otherEffects) });
  lines.push({ key: "item-level", kind: ITEM_STATS_LINE.itemLevel, text: ITEM_PAGE_COPY.itemLevel(item.itemLevel) });
  if (vendorPrice && facts?.buyPrice) {
    lines.push({ key: "vendor-price", kind: ITEM_STATS_LINE.vendorPrice, text: ITEM_PAGE_COPY.vendorPrice(formatPrice(facts.buyPrice)) });
  }
  return lines;
}
