import { needsText } from "../professions/skillRequirement";
import type { GearItemFacts } from "../../types/gearItemFacts";

/** What you need before the item is any use to you. */
export function pickNeeds(facts: GearItemFacts): string[] {
  const needs: string[] = [];
  if (facts.requires) needs.push(needsText(facts.requires));
  if (facts.reputation) needs.push(`Needs ${facts.reputation.rank} with ${facts.reputation.faction}`);
  return needs;
}
