import { BIS_ADDON_PHASE_TAGS } from "../../data/dungeonQuestsAddon/bisAddonConfig";
import { BIS_LIST_PHASES } from "../../data/bisLists/bisListPhases";
import { BIS_SLOTS } from "../../data/bisLists/bisSlots";
import { findClass } from "../../data/classes";
import { luaString } from "../auctionHouse/luaString";
import { bisAddonSlotGroup } from "./bisAddonSlotGroup";
import type { ItemPlace } from "../../types/builds/itemPlace";
import type { BisAddonItem } from "../../types/dungeonQuestsAddon/bisAddonItem";
import type { BisAddonList } from "../../types/dungeonQuestsAddon/bisAddonList";
import { FACTION } from "../../types/worldMap";

const HEADER = [
  "-- Your BiS lists from MyGamingAssistant (Best gear, My lists), packed by the addon's download on the",
  "-- Dungeons page. Download the addon again after changing a list. Bis.lua marks them in the journal.",
];

function placeLua(place: ItemPlace): string {
  return `{place = ${luaString(place.place)}, detail = ${luaString(place.detail)}}`;
}

function itemLua(item: BisAddonItem): string {
  const slot = BIS_SLOTS.find((s) => s.id === item.slot)?.label ?? item.slot;
  return (
    `      {id = ${item.id}, name = ${luaString(item.name)}, slot = ${luaString(slot)}, group = ${luaString(bisAddonSlotGroup(item.slot))}, ` +
    `alliance = ${placeLua(item.places[FACTION.alliance])}, horde = ${placeLua(item.places[FACTION.horde])}},`
  );
}

function listLua(list: BisAddonList): string[] {
  const className = findClass(list.classId)?.name ?? list.classId;
  // A later phase replaces an earlier one's rows once you have its items.
  const rank = BIS_LIST_PHASES.findIndex((p) => p.id === list.phase) + 1;
  return [
    `    {name = ${luaString(list.name)}, class = ${luaString(list.classId)}, className = ${luaString(className)}, ` +
      `spec = ${luaString(list.specId)}, tag = ${luaString(BIS_ADDON_PHASE_TAGS[list.phase])}, rank = ${rank}, items = {`,
    ...list.items.map(itemLua),
    "    }},",
  ];
}

/**
 * `BisLists.lua`: `MGADungeonQuestsBisData`, the lists the player ticked on the download card, packed on
 * `packedOn` ("9 Dec 2026"). With no lists it's the file the repo ships, and Bis.lua shows nothing.
 */
export function bisListsLua(lists: readonly BisAddonList[], packedOn: string): string {
  const packed = lists.length > 0 ? [`  packed = ${luaString(packedOn)},`] : [];
  return [...HEADER, "MGADungeonQuestsBisData = {", ...packed, "  lists = {", ...lists.flatMap(listLua), "  },", "}", ""].join("\n");
}
