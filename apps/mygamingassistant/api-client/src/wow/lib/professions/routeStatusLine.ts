import type { ResolvedRouteEntry } from "../../types/crafting";

/** "Craft Woolen Cape until 95." — what the shown route says for your skill; null with no skill entered. */
export function routeStatusLine(entries: readonly ResolvedRouteEntry[], current: number | null): string | null {
  if (current === null) return null;
  const entry = entries[current];
  if (!entry) return "You're past the end of this route.";
  if (entry.kind === "options") return `You're on the last stretch: ${entry.step.title}.`;
  return `Craft ${entry.recipe.name} until ${entry.step.to}.`;
}
