import type { BoardUnit } from "../../types/guild/boardUnit";

/** What each board counts, for "12 HKs behind". A board with no entry (the faction board has no title) falls back to points. */
export const BOARD_UNITS: Readonly<Record<string, BoardUnit>> = {
  "item-level": { one: "item level", many: "item levels" },
  "fewest-deaths": { one: "death", many: "deaths" },
  "dungeons-completed": { one: "dungeon run", many: "dungeon runs" },
  "most-farmed-boss": { one: "boss kill", many: "boss kills" },
  "honorable-kills": { one: "HK", many: "HKs" },
  "killing-blows": { one: "killing blow", many: "killing blows" },
  "deaths-to-players": { one: "death", many: "deaths" },
  "total-kills": { one: "kill", many: "kills" },
  exalted: { one: "exalted reputation", many: "exalted reputations" },
  "levels-gained": { one: "level", many: "levels" },
  "dungeons-gained": { one: "dungeon clear", many: "dungeon clears" },
  "honorable-kills-gained": { one: "HK", many: "HKs" },
  "killing-blows-gained": { one: "killing blow", many: "killing blows" },
  "total-kills-gained": { one: "kill", many: "kills" },
};

export const DEFAULT_BOARD_UNIT: BoardUnit = { one: "point", many: "points" };
