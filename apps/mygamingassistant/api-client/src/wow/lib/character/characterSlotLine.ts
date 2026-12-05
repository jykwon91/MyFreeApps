import { CHARACTER_COPY } from "../../data/character/characterCopy";
import { knownItemLevel } from "./knownItemLevel";

/** "Head · ilvl 63" under an item's name; just the socket when the item has no level. */
export function characterSlotLine(slot: string, itemLevel: number): string {
  const level = knownItemLevel(itemLevel);
  return level === null ? slot : `${slot} · ${CHARACTER_COPY.shortItemLevel(level)}`;
}
