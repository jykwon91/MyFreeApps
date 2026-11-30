import type { CraftReagent } from "@/games/wow-forever/types/crafting";

/** How a material can be crafted. */
export interface FarmCraft {
  /** "Alchemy"; "" when the data doesn't name the profession. */
  profession: string;
  /** "Transmute: Air to Fire"; "" when only the reagents are known. */
  recipe: string;
  /** One craft's reagents, and how many it makes. */
  reagents: readonly CraftReagent[];
  count: number;
  /** The recipe's own profession makes it. */
  own: boolean;
}
