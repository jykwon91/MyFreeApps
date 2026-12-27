import clsx from "clsx";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import CraftColorsLine from "@/games/wow-forever/components/crafting/CraftColorsLine";
import CraftEffectLine from "@/games/wow-forever/components/crafting/CraftEffectLine";
import CraftLearnLine from "@/games/wow-forever/components/crafting/CraftLearnLine";
import type { CraftPlace } from "@mygamingassistant/api-client/wow/types/craftPlace";
import CraftReagents from "@/games/wow-forever/components/crafting/CraftReagents";
import CraftSpecChip from "@/games/wow-forever/components/crafting/CraftSpecChip";
import SourceUnknownChip from "@/games/wow-forever/components/crafting/SourceUnknownChip";
import RecipeRef from "@/games/wow-forever/components/recipes/RecipeRef";
import GameIcon from "@/games/wow-forever/components/shared/GameIcon";
import { recipeIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIcons";
import { rowStateClass } from "@/games/wow-forever/components/crafting/craftRowStyles";
import type { RowState } from "@mygamingassistant/api-client/wow/types/craftRowState";
import { SPEC_NAME_FALLBACK } from "@mygamingassistant/api-client/wow/crafting/specNameMap";
import { learnAt, sourceUnknown } from "@mygamingassistant/api-client/wow/crafting/craftRoute";
import type { PriceBook } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import type { CraftingProfession, CraftRecipe, CraftRouteOptions, TrainerSkills } from "@mygamingassistant/api-client/wow/types/crafting";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";

interface CraftOptionsRowProps {
  step: CraftRouteOptions;
  recipes: readonly CraftRecipe[];
  trainerSkills: TrainerSkills;
  state: RowState;
  /** Links each recipe name to its full recipe. */
  profession: CraftingProfession;
  professionLabel: string;
  place: CraftPlace;
  /** Specialization spell -> its name, for the chip on an option only one can learn. */
  specNames: ReadonlyMap<number, string>;
  /** Say what each item does (Engineering). */
  showEffect: boolean;
  priceBook: PriceBook | null;
}

/** The end of the route where several recipes could work — each with its skill, materials and source. */
export default function CraftOptionsRow({
  step,
  recipes,
  trainerSkills,
  state,
  profession,
  professionLabel,
  place,
  specNames,
  showEffect,
  priceBook,
}: CraftOptionsRowProps) {
  return (
    <li
      id={`craft-${step.from}`}
      aria-current={state === "current" ? "step" : undefined}
      className={clsx("p-3 space-y-3 scroll-mt-24", rowStateClass(state))}
    >
      <div className="space-y-1">
        <p className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-muted px-2 py-0.5 text-sm font-semibold tabular-nums">
            {step.from}–{step.to}
          </span>
          <span className="font-medium">{step.title}</span>
          {state === "current" ? (
            <span className="rounded bg-primary px-1.5 py-0.5 text-xs text-primary-foreground">You are here</span>
          ) : null}
          {step.confidence === "unconfirmed" ? <ProvenanceBadge provenance={PROVENANCE.unconfirmed} /> : null}
        </p>
        <p className="text-sm text-muted-foreground">{step.intro}</p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {recipes.map((recipe, i) => (
          <li key={recipe.spell} className="rounded-lg border bg-card p-3 space-y-1.5">
            <p className="flex flex-wrap items-center gap-2">
              <RecipeRef profession={profession} spell={recipe.spell} name={recipe.name} className="inline-flex items-center gap-2 font-medium">
                <GameIcon icon={recipeIcon(recipe)} size={24} alt="" />
                {recipe.name}
              </RecipeRef>
              {sourceUnknown(recipe) ? <SourceUnknownChip /> : null}
              {recipe.spec !== undefined ? <CraftSpecChip name={specNames.get(recipe.spec) ?? SPEC_NAME_FALLBACK} /> : null}
            </p>
            {showEffect ? <CraftEffectLine recipe={recipe} file={place.file} professionLabel={professionLabel} /> : null}
            <p className="text-xs text-muted-foreground">{step.options[i].detail}</p>
            <CraftColorsLine recipe={recipe} />
            <CraftReagents reagents={recipe.reagents} place={place} professionLabel={professionLabel} priceBook={priceBook} />
            <CraftLearnLine learn={learnAt(recipe, trainerSkills)} professionLabel={professionLabel} place={place} />
          </li>
        ))}
      </ul>
    </li>
  );
}
