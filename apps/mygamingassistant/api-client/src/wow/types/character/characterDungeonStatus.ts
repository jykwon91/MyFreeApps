import type { DUNGEON_STATUS } from "../../data/character/characterDungeonStatus";

export type CharacterDungeonStatus = (typeof DUNGEON_STATUS)[keyof typeof DUNGEON_STATUS];
