/** A quest that gives gear, as Blizzard's Forever API has it (`scripts/wow_quest_rewards/build.py`). */
export interface ApiQuest {
  id: number;
  title: string;
  minLevel: number | null;
  /** null = both. */
  faction: "alliance" | "horde" | null;
  /** "warlock", "mage"…; empty = every class. */
  classes: string[];
  reputations: QuestReputationNeed[];
  /** "Raid", "Dungeon"…; null for an ordinary quest. */
  type: string | null;
  /** You get all of these. */
  items: number[];
  /** You choose one of these. */
  choices: number[];
}

/** A standing band a quest asks for, in the game's raw reputation points (Neutral 0, Friendly 3000…). */
export interface QuestReputationNeed {
  id: number;
  name: string;
  min: number | null;
  max: number | null;
}
