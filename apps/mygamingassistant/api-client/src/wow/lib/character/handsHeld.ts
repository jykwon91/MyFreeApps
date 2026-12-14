/** What the worn weapons leave room for, told by Blizzard's inventory type so it holds without item data. Pure. */
import {
  MAIN_HAND_SLOT,
  OFF_HAND_SLOT,
  SHIELD_INVENTORY_TYPE,
  TWO_HAND_INVENTORY_TYPE,
} from "../../data/character/characterConfig";
import { handKind } from "../guild/handKind";
import type { CharacterItem } from "../../types/character/characterItem";
import type { ClientItem } from "../../types/clientItem";

export function wieldsTwoHander(worn: readonly CharacterItem[]): boolean {
  return worn.some((w) => w.slot === MAIN_HAND_SLOT && w.inventory_type === TWO_HAND_INVENTORY_TYPE);
}

/** True when `item` mustn't go in the off hand: a two-hander fills it, or it's a weapon and a shield is there. */
export function offHandClosedTo(worn: readonly CharacterItem[], item: Pick<ClientItem, "slot" | "itemType">): boolean {
  if (wieldsTwoHander(worn)) return true;
  const shield = worn.some((w) => w.slot === OFF_HAND_SLOT && w.inventory_type === SHIELD_INVENTORY_TYPE);
  return shield && handKind(item) === "one_hand";
}
