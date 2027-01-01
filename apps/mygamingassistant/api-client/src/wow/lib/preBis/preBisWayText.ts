import { formatCost } from "../../crafting/matPrices";
import { PRE_BIS_COPY } from "../../data/preBis/preBisCopy";
import { professionLabel } from "../itemPages/craftedText";
import { chanceText } from "./chanceText";
import type { CraftedBy } from "../../types/itemPages/craftedBy";
import type { PreBisQuestStep } from "../../types/preBis/preBisQuestStep";
import type { PreBisWay } from "../../types/preBis/preBisWay";

type WayOf<K extends PreBisWay["kind"]> = Extract<PreBisWay, { kind: K }>;

/** "Drops from Mob in Dungeon, 12% per kill." */
export function bossWayText(way: WayOf<"boss">): string {
  return `${way.raid ? "Raid drop: " : "Drops from "}${way.mob} in ${way.instance.name}, ${chanceText(way.chance)} per kill.`;
}

/** "Quest reward: Title (level 20 to pick up), 3 quests in the chain". `steps` is the chain's length when it is known. */
export function questWayText(way: WayOf<"quest">, steps: number | undefined): string {
  return `Quest reward${way.raid ? " (needs a raid)" : ""}: ${way.title} (level ${way.minLevel} to pick up)${steps !== undefined && steps > 1 ? `, ${steps} quests in the chain` : ""}`;
}

export function vendorWayText(way: WayOf<"vendor">): string {
  return `Sold by ${way.vendor}.`;
}

/** "Reputation: Honored with Faction, 2g 50s." */
export function reputationWayText(way: WayOf<"reputation">): string {
  return `Reputation: ${way.rank} with ${way.faction}${way.price !== null ? `, ${formatCost(way.price)}` : ""}.`;
}

/** "Open-world drop, levels 30-35: best from Mob (3% per kill)." */
export function dropWayText(way: WayOf<"drop">): string {
  let from = way.zones.length ? `: ${way.zones.join(", ")}` : "";
  if (way.mob) from = `: best from ${way.mob} (${chanceText(way.chance ?? 0)} per kill)`;
  return `${way.raid ? "World boss drop (needs a raid)" : "Open-world drop"}, levels ${way.levels[0]}-${way.levels[1]}${from}.`;
}

export function containerWayText(way: WayOf<"container">): string {
  return `Found in ${way.names.join(", ")}.`;
}

function learnt(learn: string): string {
  if (learn === "item") return "from a recipe";
  if (learn === "trainer") return "from a trainer";
  if (learn === "start") return "with the profession";
  return learn ? `from a ${learn}` : "source not known";
}

/** "Crafted: Tailoring 225, learned from a recipe" (the pattern's name and the full stop follow). */
export function craftedLeadText(craft: CraftedBy): string {
  return `Crafted: ${professionLabel(craft.profession)} ${craft.skill}, learned ${learnt(craft.learn)}`;
}

/** What a quest step has you do: its goals, or just the turn-in. */
export function questStepTask(step: PreBisQuestStep): string {
  if (step.objectives.length === 0) return PRE_BIS_COPY.noGoal;
  return step.objectives.map((o) => `${o.name}${o.count > 1 ? ` x${o.count}` : ""}${o.insideDungeon ? " (inside the dungeon)" : ""}`).join(", ");
}

/** "(level 20, needs a dungeon group)". */
export function questStepLevelText(step: PreBisQuestStep): string {
  return `(level ${step.minLevel}${step.instanceId !== null ? ", needs a dungeon group" : ""})`;
}
