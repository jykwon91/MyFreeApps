import type { CraftRecipe } from "@mygamingassistant/api-client/wow/types/crafting";

/** "You make this yourself with Bolt of Linen Cloth: 2 Linen Cloth each." — or the lead alone when no recipe is known. */
export function makeItSentence(maker: CraftRecipe | undefined, lead: string): string {
  if (!maker) return `${lead}.`;
  return `${lead} with ${maker.name}: ${maker.reagents.map((reagent) => `${reagent.count} ${reagent.name}`).join(" + ")} each.`;
}
