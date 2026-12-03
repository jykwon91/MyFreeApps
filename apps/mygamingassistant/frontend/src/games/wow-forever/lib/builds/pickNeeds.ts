import type { GearItemFacts } from "@/games/wow-forever/types/gearItemFacts";

/** What you need before the item is any use to you. */
export function pickNeeds(facts: GearItemFacts): string[] {
  const needs: string[] = [];
  if (facts.requires) needs.push(`Needs ${facts.requires.skill} ${facts.requires.rank}`);
  if (facts.reputation) needs.push(`Needs ${facts.reputation.rank} with ${facts.reputation.faction}`);
  return needs;
}
