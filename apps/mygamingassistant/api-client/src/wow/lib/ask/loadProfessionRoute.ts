/**
 * A profession's whole route for the "Ask" chat, loaded the first time it's
 * asked about: a crafting guide's route joined to its recipe data (the same
 * `resolveRoute` its page uses), or a hand-written guide's steps.
 */
import { resolveRoute } from "../../crafting/craftRoute";
import { loadCraftingData } from "../../crafting/loadCraftingData";
import type { GuideProfession } from "../../data/professions/professionPicker";
import { isCraftingProfession } from "../guideProfession";
import type { AskProfessionRoute } from "../../types/ask/askProfessionRoute";

export async function loadProfessionRoute(profession: GuideProfession): Promise<AskProfessionRoute> {
  if (isCraftingProfession(profession)) {
    const [{ CRAFTING_ROUTES }, data] = await Promise.all([
      import("../../data/professions/crafting/craftingRoutes"),
      loadCraftingData(profession),
    ]);
    return {
      kind: "crafting",
      entries: resolveRoute(CRAFTING_ROUTES[profession], data.recipes, data.trainerSkills),
      priced: true,
    };
  }
  const { GUIDE_ROUTES } = await import("../../data/professions/guideRoutes");
  return { kind: "guide", steps: GUIDE_ROUTES[profession] };
}
