import { jsonFile } from "../jsonFile";
import type { OtherItem } from "../../types/itemPages/otherItem";
import type { OtherItemsFile } from "../../types/itemPages/otherItemsFile";

const otherItems = jsonFile<OtherItemsFile>(() => import("../../data/items/otherItems.json"));

/** A reward item outside the gear list, with the client build it came from; null when there's none. */
export async function loadOtherItem(itemId: number): Promise<{ item: OtherItem; clientBuild: string } | null> {
  const file = await otherItems();
  const item = file.items[String(itemId)];
  return item ? { item, clientBuild: file.clientBuild } : null;
}
