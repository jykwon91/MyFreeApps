import { questsFor } from "../../food/recipeSources";
import { isAuctionable } from "../itemPages/auctionable";
import { npcFor } from "../npcs/npcSides";
import { professionLabel } from "../itemPages/craftedText";
import { itemSourceSections, splitInstanceDrops } from "../itemPages/itemSourceSections";
import { noSourceText } from "../itemPages/noSourceText";
import { questStartPlace, questStartText } from "../itemPages/questStartText";
import type { ItemPlace } from "../../types/builds/itemPlace";
import type { PlaceSeeker } from "../../types/builds/placeSeeker";
import type { ItemPage } from "../../types/itemPages/itemPage";
import type { MobSpot } from "../../types/recipeSources";
import { FACTION } from "../../types/worldMap";

function at(spot: Pick<MobSpot, "x" | "y" | "subzone">): string {
  const coords = `${spot.x}, ${spot.y}`;
  return spot.subzone ? `${spot.subzone} (${coords})` : coords;
}

/**
 * The most practical way to get an item, in the item page's own order (vendor,
 * your quest, dungeon, crafted, open world, containers). A vendor of the other
 * faction, or a quest for another faction or class, is no way at all.
 */
export function itemPlace(page: ItemPage, { faction, classId, level }: PlaceSeeker): ItemPlace {
  const { sources, quests, instanceDrops } = page.sources;
  const { dungeon, raid } = splitInstanceDrops(instanceDrops);
  const other = faction === FACTION.alliance ? FACTION.horde : FACTION.alliance;
  const yours = questsFor(quests, faction).filter((q) => !q.classes || q.classes === classId);
  // One you can pick up now, else the one that opens soonest.
  const quest = yours.find((q) => q.minLevel <= level) ?? [...yours].sort((a, b) => a.minLevel - b.minLevel)[0];
  const vendor = sources.vendors.find((v) => v.faction !== other);

  for (const section of itemSourceSections(page, faction)) {
    if (section === "vendor" && vendor) {
      return { kind: "vendor", place: vendor.zoneName, detail: `Buy from ${vendor.name}, ${at(vendor)}` };
    }
    if (section === "quest" && quest) {
      const giver = npcFor(quest.givers, faction);
      if (!giver && quest.start) {
        const place = questStartPlace(quest.start) || "Quests";
        return { kind: "quest", place, detail: `${quest.title} (level ${quest.level}): ${questStartText(quest.start)}` };
      }
      if (!giver) return { kind: "quest", place: "Quests", detail: `${quest.title} (level ${quest.level})` };
      return { kind: "quest", place: giver.zoneName, detail: `${quest.title} (level ${quest.level}), from ${giver.name}, ${at(giver)}` };
    }
    if (section === "dungeon") {
      return { kind: "dungeon", place: dungeon[0].instance.name, detail: `Drops from ${dungeon[0].name}` };
    }
    if (section === "crafted") {
      const [craft] = page.facts.crafted;
      const profession = professionLabel(craft.profession);
      const how = isAuctionable(page.facts.bind)
        ? `Craft ${craft.recipe} (skill ${craft.skill}), or buy it from someone who can`
        : `Craft ${craft.recipe} (skill ${craft.skill}) yourself: it binds when picked up, so you need ${profession}`;
      return { kind: "crafted", place: profession, detail: how };
    }
    if (section === "drop" && sources.drop) {
      const { drop } = sources;
      const [mob] = drop.mobs;
      const levels = `levels ${drop.levels[0]}–${drop.levels[1]}`;
      if (!mob?.spot) return { kind: "drop", place: drop.zones[0] ?? "Anywhere", detail: `Random drop from mobs, ${levels}` };
      return { kind: "drop", place: mob.spot.zoneName, detail: `Drops from ${mob.name}, ${at(mob.spot)}` };
    }
    if (section === "container") {
      return { kind: "container", place: sources.containers[0] ?? "Containers", detail: "Found inside it" };
    }
    if (section === "raid") {
      return { kind: "raid", place: raid[0].instance.name, detail: `Raid drop from ${raid[0].name} (needs a raid)` };
    }
  }
  if (sources.vendors.length > 0 || quests.length > 0) {
    return { kind: "closed", place: "Not open to you", detail: "Only the other faction or another class can buy it or get it from a quest." };
  }
  return { kind: "unknown", place: "Not known yet", detail: noSourceText(page.item.id) };
}
