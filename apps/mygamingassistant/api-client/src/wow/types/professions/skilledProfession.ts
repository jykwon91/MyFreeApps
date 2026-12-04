import type { CraftingProfession } from "../crafting";
import type { GatheringProfession } from "../gathering/gatheringProfession";

/** A profession whose guide has a "Your skill" box. */
export type SkilledProfession = CraftingProfession | GatheringProfession;
