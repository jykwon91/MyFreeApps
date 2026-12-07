import { ITEM_BROWSER_COPY } from "@mygamingassistant/api-client/wow/data/itemBrowser/itemBrowserCopy";
import { ITEM_CHANGE_LABELS, ITEM_CLASS_GROUP_LABELS } from "@mygamingassistant/api-client/wow/data/itemBrowser/itemBrowserConfig";
import { QUALITY_LABELS } from "@mygamingassistant/api-client/wow/data/itemQualityStyles";
import { SLOT_LABELS } from "@mygamingassistant/api-client/wow/data/itemSlots";
import type { ItemBrowserFilters } from "@mygamingassistant/api-client/wow/types/itemBrowser/itemBrowserFilters";
import { ITEM_FILTER_KIND } from "../constants/wowItems";
import type { ItemFilterChip } from "../types/ItemFilterChip";

function bound(kind: ItemFilterChip["kind"], legend: string, value: number | null, wording: (legend: string) => string): ItemFilterChip[] {
  return value === null ? [] : [{ kind, value: String(value), label: `${wording(legend)} ${value}` }];
}

/**
 * The item filters that are on, one chip each (a picked value, a level bound). The chip row and the Filters button's
 * count both read this, so they never disagree; a test holds its length to `activeFilterCount`.
 */
export function itemBrowserFilterChips(filters: ItemBrowserFilters): ItemFilterChip[] {
  const { rangeFromLabel, rangeToLabel, requiredLevelLegend, itemLevelLegend } = ITEM_BROWSER_COPY;
  return [
    ...filters.qualities.map((value) => ({ kind: ITEM_FILTER_KIND.quality, value, label: QUALITY_LABELS[value] })),
    ...filters.groups.map((value) => ({ kind: ITEM_FILTER_KIND.group, value, label: ITEM_CLASS_GROUP_LABELS[value] })),
    ...filters.slots.map((value) => ({ kind: ITEM_FILTER_KIND.slot, value, label: SLOT_LABELS[value] })),
    ...filters.types.map((value) => ({ kind: ITEM_FILTER_KIND.type, value, label: value })),
    ...filters.changes.map((value) => ({ kind: ITEM_FILTER_KIND.change, value, label: ITEM_CHANGE_LABELS[value] })),
    ...bound(ITEM_FILTER_KIND.requiredMin, requiredLevelLegend, filters.requiredMin, rangeFromLabel),
    ...bound(ITEM_FILTER_KIND.requiredMax, requiredLevelLegend, filters.requiredMax, rangeToLabel),
    ...bound(ITEM_FILTER_KIND.itemLevelMin, itemLevelLegend, filters.itemLevelMin, rangeFromLabel),
    ...bound(ITEM_FILTER_KIND.itemLevelMax, itemLevelLegend, filters.itemLevelMax, rangeToLabel),
  ];
}

/** What turns a chip's filter off. */
export function withoutItemFilter(filters: ItemBrowserFilters, chip: ItemFilterChip): Partial<ItemBrowserFilters> {
  switch (chip.kind) {
    case ITEM_FILTER_KIND.quality:
      return { qualities: filters.qualities.filter((each) => each !== chip.value) };
    case ITEM_FILTER_KIND.group:
      return { groups: filters.groups.filter((each) => each !== chip.value) };
    case ITEM_FILTER_KIND.slot:
      return { slots: filters.slots.filter((each) => each !== chip.value) };
    case ITEM_FILTER_KIND.type:
      return { types: filters.types.filter((each) => each !== chip.value) };
    case ITEM_FILTER_KIND.change:
      return { changes: filters.changes.filter((each) => each !== chip.value) };
    case ITEM_FILTER_KIND.requiredMin:
      return { requiredMin: null };
    case ITEM_FILTER_KIND.requiredMax:
      return { requiredMax: null };
    case ITEM_FILTER_KIND.itemLevelMin:
      return { itemLevelMin: null };
    case ITEM_FILTER_KIND.itemLevelMax:
      return { itemLevelMax: null };
  }
}
