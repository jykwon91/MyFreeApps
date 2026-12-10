import {
  NO_ITEM_PAGE_PLACE,
  reputationRewardDetail,
  UNKNOWN_ITEM_DETAIL,
  UNSEEN_ITEM_DETAIL,
} from "../../data/dungeonQuestsAddon/bisAddonConfig";
import { BIS_SLOTS } from "../../data/bisLists/bisSlots";
import { MAX_LEVEL } from "../../data/levelCap";
import { itemPlace } from "../builds/itemPlace";
import { loadItemPage } from "../itemPages/itemPageLoader";
import type { BisList } from "../../types/bisLists/bisList";
import type { BisAddonItem } from "../../types/dungeonQuestsAddon/bisAddonItem";
import type { BisAddonList } from "../../types/dungeonQuestsAddon/bisAddonList";
import type { ItemPlace } from "../../types/builds/itemPlace";
import type { ItemPageResult } from "../../types/itemPages/itemPageResult";
import { ITEM_PAGE_RESULT } from "../../types/itemPages/itemPageResultKind";
import { FACTION } from "../../types/worldMap";

/** An item with no gear page: its name and the one way to get it the game files give, if any. */
function pagelessItem(result: Exclude<ItemPageResult, { kind: typeof ITEM_PAGE_RESULT.found }>, id: number): { name: string; place: ItemPlace } {
  if (result.kind === ITEM_PAGE_RESULT.other) {
    const { item } = result;
    return { name: item.name, place: { kind: "vendor", place: item.faction, detail: reputationRewardDetail(item.rank) } };
  }
  if (result.kind === ITEM_PAGE_RESULT.unseen) {
    return { name: result.name, place: { kind: "unknown", place: NO_ITEM_PAGE_PLACE, detail: UNSEEN_ITEM_DETAIL } };
  }
  return { name: `Item #${id}`, place: { kind: "unknown", place: NO_ITEM_PAGE_PLACE, detail: UNKNOWN_ITEM_DETAIL } };
}

async function addonItem(slot: BisAddonItem["slot"], id: number, classId: BisList["classId"]): Promise<BisAddonItem> {
  const result = await loadItemPage(id);
  if (result.kind === ITEM_PAGE_RESULT.found) {
    const { page } = result;
    return {
      slot,
      id,
      name: page.item.name,
      places: {
        [FACTION.alliance]: itemPlace(page, { faction: FACTION.alliance, classId, level: MAX_LEVEL }),
        [FACTION.horde]: itemPlace(page, { faction: FACTION.horde, classId, level: MAX_LEVEL }),
      },
    };
  }
  const { name, place } = pagelessItem(result, id);
  return { slot, id, name, places: { [FACTION.alliance]: place, [FACTION.horde]: place } };
}

async function addonList(list: BisList): Promise<BisAddonList> {
  const rows = BIS_SLOTS.flatMap((s) => {
    const id = list.items[s.id];
    return id === undefined ? [] : [{ slot: s.id, id }];
  });
  const items = await Promise.all(rows.map((row) => addonItem(row.slot, row.id, list.classId)));
  return { name: list.name, classId: list.classId, specId: list.specId, phase: list.phase, items };
}

/**
 * The lists, packed for the addon: each item's name and the item page's way to get it, for each faction (the
 * addon picks yours). Rejects when an item page can't be loaded, so a download never ships half its sources.
 */
export function loadBisAddonLists(lists: readonly BisList[]): Promise<BisAddonList[]> {
  return Promise.all(lists.map(addonList));
}
