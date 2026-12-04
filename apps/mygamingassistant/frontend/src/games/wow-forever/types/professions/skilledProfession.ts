import type { CraftingProfession } from "@/games/wow-forever/types/crafting";
import type { GatheringProfession } from "@/games/wow-forever/types/gathering/gatheringProfession";

/** A profession whose guide has a "Your skill" box. */
export type SkilledProfession = CraftingProfession | GatheringProfession;
