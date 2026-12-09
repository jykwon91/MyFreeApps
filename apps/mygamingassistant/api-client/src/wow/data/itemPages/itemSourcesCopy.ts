import { ITEM_SOURCE_SECTION, type ItemSourceSection } from "../../types/itemPages/itemSourceSection";
import type { Faction } from "../../types/worldMap";
import { FACTION_NAME } from "../factionNames";

/** The heading of each way to get an item. */
export const ITEM_SOURCE_TITLES: Readonly<Record<ItemSourceSection, string>> = {
  [ITEM_SOURCE_SECTION.vendor]: "Sold by",
  [ITEM_SOURCE_SECTION.quest]: "Quest reward",
  [ITEM_SOURCE_SECTION.dungeon]: "Dungeon drop",
  [ITEM_SOURCE_SECTION.crafted]: "Crafted",
  [ITEM_SOURCE_SECTION.drop]: "Drops in the open world",
  [ITEM_SOURCE_SECTION.container]: "Found in",
  [ITEM_SOURCE_SECTION.raid]: "Raid drop",
};

/** The words the sources lists say (vendors, mobs, containers, quests and instances), on the website and the phone. */
export const ITEM_SOURCES_COPY = {
  soldBy: "Sold by",
  onlyOtherVendors: (otherName: string) => `Only ${otherName} vendors sell it.`,
  moreAcrossWorld: (count: number) => `…and ${count} more across the world.`,
  showMoreVendors: (count: number) => `Show ${count} more`,
  showOtherVendors: (count: number, otherName: string, noun: string) => `Show ${count} ${otherName} ${noun}`,
  otherVendorsHeading: (otherName: string, noun: string) => `${otherName} ${noun}`,
  otherVendorsNote: "— you can't buy from these",
  limited: (stock: string) => `Limited: ${stock}`,
  mobsThatDropIt: "Mobs that drop it",
  mostlyIn: (zones: readonly string[]) => `Mostly in ${zones.join(", ")}.`,
  andMoreMobs: (count: number) => `And ${count} more mobs.`,
  andMoreMobsInside: (count: number) => `And ${count} more mobs inside.`,
  tooHighFor: (level: number) => `Too high for level ${level}`,
  worldDrop: (levels: string, zones: readonly string[]) =>
    `Random world drop from mobs ${levels}${zones.length ? `, mostly in ${zones.join(", ")}` : ""} — any of them can drop it, rarely.`,
  gatherFrom: (gather: string) => `Gather with ${gather} from`,
  foundIn: "Found in",
  whereToFindThem: "Where to find them",
  openFromBags: "— open it from your bags.",
  mostAtLead: "Most at",
  countIn: (count: number, zone: string) => `${count} in ${zone}`,
  factionOnly: (faction: Faction) => `${FACTION_NAME[faction]} only.`,
  questTitle: (title: string) => `“${title}”`,
  questFrom: (giver: string, place: string) => `From ${giver}, ${place}`,
  questFromInside: (giver: string, instance: string) => `From ${giver}, inside ${instance}`,
  questFromItemInside: (item: string, instance: string) => `Starts from ${item}, which drops inside ${instance}`,
  questFromItemDrop: (item: string, mob: string, place: string) => `Starts from ${item}, dropped by ${mob} — ${place}`,
  questFromItemQuest: (item: string, quest: string) => `Starts from ${item}, the reward of “${quest}”`,
  questFromItem: (item: string) => `Starts from ${item} — the Classic data doesn't say where it drops`,
  questFromEvent: (giver: string, event: string) => `From ${giver}, only during the ${event}`,
  questFromUnplaced: (giver: string, area: string) =>
    `From ${giver}${area ? ` (${area})` : ""} — our map can't place where they stand`,
  questFromNobody: (area: string) => `The Classic data names no one who offers it${area ? ` — it's a ${area} quest` : ""}`,
  inInstance: (instance: string, levelText: string) => `In ${instance} · ${levelText}`,
} as const;
