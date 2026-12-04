import type { DungeonQuest } from "./dungeonQuest";

/** A quest's objectives and who takes it back: what MGA Dungeon Quests' "Next:" line says. */
export type QuestTurnIn = Pick<DungeonQuest, "objectives" | "enders">;
