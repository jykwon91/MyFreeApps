import type { ItemSources } from "./recipeSources";

/** What a material's open panel says, before any list of places: how it is made, who could make it, what is known. */
export interface MatSourcePlan {
  sources: ItemSources;
  /** The profession that makes it; null = none. */
  madeBy: string | null;
  /** This profession makes it and it isn't a skinned material: the panel is only "you make this". */
  makeOnly: boolean;
  /** Also say how to make it yourself (a profession that can, though other sources exist). */
  alsoMake: boolean;
  /** Another profession makes it and no vendor of yours sells it: say to ask a player. */
  askMaker: boolean;
  /** Something is known about where it comes from. */
  known: boolean;
}
