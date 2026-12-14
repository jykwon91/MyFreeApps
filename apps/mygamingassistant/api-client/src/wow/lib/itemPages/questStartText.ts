import { ITEM_SOURCES_COPY } from "../../data/itemPages/itemSourcesCopy";
import { placeLabel } from "../../food/recipeSources";
import type { ItemQuestStart } from "../../types/itemPages/itemQuestStart";
import { ITEM_QUEST_START_KIND } from "../../types/itemPages/itemQuestStartKind";
import type { MobSpot } from "../../types/recipeSources";

/** "Starts from Harnessing Shadows, which drops inside Dire Maul": how a quest no giver on the map offers starts. */
export function questStartText(start: ItemQuestStart): string {
  const instance = start.instance?.name ?? start.area;
  switch (start.kind) {
    case ITEM_QUEST_START_KIND.inside:
      return ITEM_SOURCES_COPY.questFromInside(start.name, instance);
    case ITEM_QUEST_START_KIND.itemInside:
      return ITEM_SOURCES_COPY.questFromItemInside(start.name, instance);
    case ITEM_QUEST_START_KIND.itemDrop:
      return ITEM_SOURCES_COPY.questFromItemDrop(start.name, start.via, start.spot ? placeLabel(start.spot) : start.area);
    case ITEM_QUEST_START_KIND.itemQuest:
      return ITEM_SOURCES_COPY.questFromItemQuest(start.name, start.via);
    case ITEM_QUEST_START_KIND.item:
      return ITEM_SOURCES_COPY.questFromItem(start.name);
    case ITEM_QUEST_START_KIND.event:
      return ITEM_SOURCES_COPY.questFromEvent(start.name, start.via);
    case ITEM_QUEST_START_KIND.npc:
      return ITEM_SOURCES_COPY.questFromUnplaced(start.name, start.area);
    case ITEM_QUEST_START_KIND.none:
      return ITEM_SOURCES_COPY.questFromNobody(start.area);
  }
}

/** Where to go to start it: the mob that drops its item, else the door of its dungeon or raid; null when neither is placed. */
export function questStartSpot(start: ItemQuestStart): MobSpot | null {
  return start.spot ?? start.instance?.entrance ?? null;
}

/** Who or what is at `questStartSpot`: the mob that drops its item, else its dungeon or raid. */
export function questStartSpotName(start: ItemQuestStart): string {
  if (start.spot) return start.via;
  return start.instance?.name ?? start.name;
}

/** The place a quest no giver on the map offers belongs to: its dungeon or raid, the mob's zone, else the quest's zone. */
export function questStartPlace(start: ItemQuestStart): string {
  return start.instance?.name ?? start.spot?.zoneName ?? start.area;
}
