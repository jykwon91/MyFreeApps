/** How a quest no World Map giver offers starts (`scripts/wow_item_pages/quest_starts.py`'s `START_*`). */
export const ITEM_QUEST_START_KIND = {
  /** Its giver stands inside a dungeon or raid. */
  inside: "inside",
  /** An item starts it, and the item drops inside a dungeon or raid. */
  itemInside: "itemInside",
  /** An item starts it, and an open-world mob drops the item. */
  itemDrop: "itemDrop",
  /** An item starts it, and another quest gives the item. */
  itemQuest: "itemQuest",
  /** An item starts it, and the Classic data doesn't say where the item comes from. */
  item: "item",
  /** Its giver only comes out for a world event. */
  event: "event",
  /** Its giver has no spawn the World Map can place (summoned by a script, or standing where no map zone covers). */
  npc: "npc",
  /** The Classic data names no giver and no item for it. */
  none: "none",
} as const;
export type ItemQuestStartKind = (typeof ITEM_QUEST_START_KIND)[keyof typeof ITEM_QUEST_START_KIND];
