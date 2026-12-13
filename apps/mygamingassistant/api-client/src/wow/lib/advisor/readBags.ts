/** The character's bags, bank, mail and auctions out of Syndicator's SavedVariables. Pure. */
import { asList, asRecord } from "./luaShapes";
import type { AdvisorBags } from "../../types/advisor/advisorBags";
import type { InventoryEntry } from "../../types/advisor/inventoryEntry";
import type { LuaData } from "../../types/advisor/luaData";

type Where = "bags" | "bank" | "mail" | "auctions";

function characterName(key: string, entry: LuaData): string {
  const name = asRecord(asRecord(entry).details).character;
  return typeof name === "string" ? name : key.replace(/-[^-]*$/, "");
}

/** Every character the file has, by its name. */
export function bagCharacters(file: Record<string, LuaData>): string[] {
  return Object.entries(asRecord(asRecord(file.SYNDICATOR_DATA).Characters)).map(([key, entry]) => characterName(key, entry));
}

/** Null when the file has no character called `fullName` (first name and surname, any case). */
export function readBags(file: Record<string, LuaData>, fullName: string, savedAt: number): AdvisorBags | null {
  const characters = Object.entries(asRecord(asRecord(file.SYNDICATOR_DATA).Characters));
  const found = characters.find(([key, entry]) => characterName(key, entry).toLowerCase() === fullName.toLowerCase());
  if (!found) return null;
  const [key, raw] = found;
  const character = asRecord(raw);
  const items: Record<string, InventoryEntry> = {};
  const add = (slot: LuaData, where: Where) => {
    const { itemID, itemCount, isBound } = asRecord(slot);
    if (typeof itemID !== "number") return;
    const count = typeof itemCount === "number" && itemCount > 0 ? itemCount : 1;
    const entry = (items[itemID] ??= { bags: 0, bank: 0, mail: 0, auctions: 0, unbound: 0 });
    entry[where] += count;
    if (where !== "auctions" && isBound !== true) entry.unbound += count;
  };
  for (const container of asList(character.bags)) for (const slot of asList(container)) add(slot, "bags");
  for (const container of asList(character.bank)) for (const slot of asList(container)) add(slot, "bank");
  for (const tab of asList(character.bankTabs)) for (const slot of asList(asRecord(tab).slots)) add(slot, "bank");
  for (const slot of asList(character.mail)) add(slot, "mail");
  for (const slot of asList(character.auctions)) add(slot, "auctions");
  return { character: characterName(key, raw), savedAt, items };
}
