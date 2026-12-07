export const ITEM_SOURCE_SECTION = {
  vendor: "vendor",
  quest: "quest",
  dungeon: "dungeon",
  crafted: "crafted",
  drop: "drop",
  container: "container",
  raid: "raid",
} as const;
export type ItemSourceSection = (typeof ITEM_SOURCE_SECTION)[keyof typeof ITEM_SOURCE_SECTION];
