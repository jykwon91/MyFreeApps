import type { QuestEnder } from "./questEnder";
import type { WowClassId } from "../../data/classes";
import type { QuestChainStep } from "./questChainStep";
import type { QuestGiver } from "./questGiver";
import type { QuestPickupStep } from "./questPickupStep";
import type { QuestObjective } from "./questObjective";
import type { QuestReward } from "./questReward";
import type { QuestSkill } from "./questSkill";
import type { Faction } from "../worldMap";

/**
 * One quest on a dungeon page. Every quest is in the Forever client (`QuestV2`).
 * When the operator's client has seen it (`seenOn`), its title, levels,
 * objectives and rewards are the client's, and so is whether it can be shared
 * when that client said (`shareableSeen`); otherwise they, like everything else
 * here, are Classic data.
 */
export interface DungeonQuest {
  id: number;
  title: string;
  /** The quest's level; a "your level" quest shows the level you can take it at. */
  level: number;
  minLevel: number;
  /** Alliance, Horde or both ("N"). */
  side: Faction;
  /** Empty = every class. */
  classes: readonly WowClassId[];
  /** The profession it, or a quest before it, needs (the hardest); null when none. */
  skill: QuestSkill | null;
  givers: readonly QuestGiver[];
  /** The quests before it, earliest first; empty when it starts on its own. */
  chain: readonly QuestChainStep[];
  /** The same quests as `chain`, each with its giver and where they stand (for "Before you go"). */
  pickupSteps: readonly QuestPickupStep[];
  /** The quests it leads on to, next first; empty when the line ends here. */
  after: readonly QuestChainStep[];
  /** Whether the quest log's Share button works for it; null when neither the client nor Classic says. */
  shareable: boolean | null;
  /** True when `shareable` is what the operator's client says, not Classic data. */
  shareableSeen: boolean;
  objectives: readonly QuestObjective[];
  /** You get all of these. */
  rewards: readonly QuestReward[];
  /** You choose one of these. */
  choices: readonly QuestReward[];
  /** Who takes it back (Classic names). */
  enders: readonly QuestEnder[];
  /** The day the operator's client last wrote its quest cache (YYYY-MM-DD), or null when it hasn't seen this quest. */
  seenOn: string | null;
}
