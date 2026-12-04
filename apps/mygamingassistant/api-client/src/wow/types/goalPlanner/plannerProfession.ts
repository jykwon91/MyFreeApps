import type { PROFESSION } from "../../data/professions/professionTypes";
import type { CraftingProfession } from "../crafting";

/** A profession the Goal planner can level: every crafting one (First Aid included) and Cooking. */
export type PlannerProfession = CraftingProfession | typeof PROFESSION.cooking;
