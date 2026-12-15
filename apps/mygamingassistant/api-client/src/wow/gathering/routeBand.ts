import { UNTRAINED_SKILL } from "../data/professions/gathering/gatheringConfig";
import type { RouteStep } from "../data/professions/professionTypes";
import type { ResolvedNode } from "../types/gathering/resolvedNode";

/** The nodes a route step names, in its order; rare ones it doesn't name stay out. */
export function bandNodes(step: RouteStep, nodes: readonly ResolvedNode[]): ResolvedNode[] {
  if (step.kind !== "craft" || !step.gather) return [];
  return step.gather.flatMap((name) => nodes.filter((n) => n.node.node === name));
}

/** The index of the band you're in: the first one that ends above your skill, else the last (you're done). */
export function currentBandIndex(route: readonly RouteStep[], skill: number | null): number {
  const at = skill ?? UNTRAINED_SKILL;
  const bands = route.map((step, index) => ({ step, index })).filter(({ step }) => step.kind === "craft" && step.gather);
  const current = bands.find(({ step }) => at < Number(step.skill.split("–")[1]));
  return (current ?? bands[bands.length - 1])?.index ?? -1;
}

/** The skill a band's zones are ranked for: yours while you're in it, else the band's first. */
export function bandSkill(skillRange: string, skill: number | null): number {
  const [from, to] = skillRange.split("–").map(Number);
  return skill !== null && skill >= from && skill < to ? skill : from;
}
