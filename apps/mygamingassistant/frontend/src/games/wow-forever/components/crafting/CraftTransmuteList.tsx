import CraftColorsLine from "@/games/wow-forever/components/crafting/CraftColorsLine";
import CraftLearnLine from "@/games/wow-forever/components/crafting/CraftLearnLine";
import type { CraftPlace } from "@mygamingassistant/api-client/wow/types/craftPlace";
import RecipeRef from "@/games/wow-forever/components/recipes/RecipeRef";
import GameIcon from "@/games/wow-forever/components/shared/GameIcon";
import CraftReagents from "@/games/wow-forever/components/crafting/CraftReagents";
import SourceUnknownChip from "@/games/wow-forever/components/crafting/SourceUnknownChip";
import { learnAt, sourceUnknown } from "@mygamingassistant/api-client/wow/crafting/craftRoute";
import { recipeIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIcons";
import { TRANSMUTES_TEXT } from "@mygamingassistant/api-client/wow/data/professions/crafting/transmutesText";
import { transmutes } from "@mygamingassistant/api-client/wow/crafting/transmutes";
import type { CraftingProfession, CraftRecipe, TrainerSkills } from "@mygamingassistant/api-client/wow/types/crafting";

interface CraftTransmuteListProps {
  recipes: readonly CraftRecipe[];
  trainerSkills: TrainerSkills;
  /** Links each recipe name to its full recipe. */
  profession: CraftingProfession;
  professionLabel: string;
  place: CraftPlace;
}

/** Alchemy's Transmute recipes: not on the route, listed so you know which exist and how to learn them. */
export default function CraftTransmuteList({ recipes, trainerSkills, profession, professionLabel, place }: CraftTransmuteListProps) {
  const list = transmutes(recipes);
  if (!list.length) return null;
  return (
    <section className="space-y-2" aria-labelledby="transmutes-heading" data-testid="transmutes">
      <h3 id="transmutes-heading" className="font-semibold">
        {TRANSMUTES_TEXT.title}
      </h3>
      <p className="text-sm text-muted-foreground">{TRANSMUTES_TEXT.intro}</p>
      <ul className="grid gap-3 sm:grid-cols-2">
        {list.map((recipe) => (
          <li key={recipe.spell} className="rounded-lg border bg-card p-3 space-y-1.5">
            <p className="flex flex-wrap items-center gap-2">
              <RecipeRef profession={profession} spell={recipe.spell} name={recipe.name} className="inline-flex items-center gap-2 font-medium">
                <GameIcon icon={recipeIcon(recipe)} size={24} alt="" />
                {recipe.name}
              </RecipeRef>
              {sourceUnknown(recipe) ? <SourceUnknownChip /> : null}
            </p>
            <CraftColorsLine recipe={recipe} />
            <CraftReagents reagents={recipe.reagents} place={place} professionLabel={professionLabel} />
            <CraftLearnLine learn={learnAt(recipe, trainerSkills)} professionLabel={professionLabel} place={place} />
          </li>
        ))}
      </ul>
    </section>
  );
}
