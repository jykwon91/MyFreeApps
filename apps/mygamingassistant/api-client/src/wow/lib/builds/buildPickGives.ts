import { BUILDS_COPY } from "../../data/builds/buildsCopy";
import type { ClientItem } from "../../types/clientItem";
import { itemStatLines } from "../itemPages/itemStatLines";

/** What a ranked item gives you, short: "120 Armor", "+12 Stamina". */
export function buildPickGives(item: ClientItem): string[] {
  const armor = item.armor ? [`${item.armor} Armor`] : [];
  return [...armor, ...itemStatLines(item).map((line) => line.text.replace(/^Equip: /, ""))];
}

/** The same, as one line, or null when the item gives nothing to list. */
export function buildPickGivesLine(item: ClientItem): string | null {
  const gives = buildPickGives(item);
  return gives.length > 0 ? gives.join(BUILDS_COPY.givesSeparator) : null;
}
