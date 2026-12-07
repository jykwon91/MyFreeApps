import { Link } from "react-router-dom";
import CharacterCraftingRecipes from "@/games/wow-forever/components/character/CharacterCraftingRecipes";
import CharacterRecipeGroups from "@/games/wow-forever/components/character/CharacterRecipeGroups";
import {
  craftingProfession,
  groupKnownRecipes,
  guideProfession,
  professionGuideHref,
} from "@mygamingassistant/api-client/wow/lib/character/characterProfessions";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { recipeProfession } from "@mygamingassistant/api-client/wow/lib/recipes/recipeProfession";
import type { CharacterProfession } from "@mygamingassistant/api-client/wow/types/character/characterProfession";

/** An open profession card: a link to our guide, then the recipes the character knows. */
export default function CharacterProfessionRecipes({ profession }: { profession: CharacterProfession }) {
  const guide = guideProfession(profession.id);
  const crafting = craftingProfession(guide);
  return (
    <div className="space-y-3">
      {guide && (
        <Link
          to={professionGuideHref(guide, profession.skill)}
          className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          {CHARACTER_COPY.professionGuide(profession.name, profession.skill)}
        </Link>
      )}
      {crafting && <CharacterCraftingRecipes profession={profession} crafting={crafting} />}
      {!crafting && <CharacterRecipeGroups groups={groupKnownRecipes(profession.recipes, profession.skill, null)} profession={recipeProfession(guide)} />}
    </div>
  );
}
