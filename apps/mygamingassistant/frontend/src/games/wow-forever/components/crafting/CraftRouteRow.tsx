import clsx from "clsx";
import RecipeRef from "@/games/wow-forever/components/recipes/RecipeRef";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import CraftColorsLine from "@/games/wow-forever/components/crafting/CraftColorsLine";
import CraftEffectLine from "@/games/wow-forever/components/crafting/CraftEffectLine";
import CraftLearnLine from "@/games/wow-forever/components/crafting/CraftLearnLine";
import type { CraftPlace } from "@mygamingassistant/api-client/wow/types/craftPlace";
import CraftReagents from "@/games/wow-forever/components/crafting/CraftReagents";
import CraftRowCost from "@/games/wow-forever/components/crafting/CraftRowCost";
import CraftRowProfit from "@/games/wow-forever/components/crafting/CraftRowProfit";
import SourceUnknownChip from "@/games/wow-forever/components/crafting/SourceUnknownChip";
import GameIcon from "@/games/wow-forever/components/shared/GameIcon";
import { recipeIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIcons";
import { CRAFT_ROW_GRID, rowStateClass } from "@/games/wow-forever/components/crafting/craftRowStyles";
import type { RowState } from "@mygamingassistant/api-client/wow/types/craftRowState";
import { sourceUnknown } from "@mygamingassistant/api-client/wow/crafting/craftRoute";
import type { PriceBook } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import type { CraftingProfession, ResolvedCraftStep } from "@mygamingassistant/api-client/wow/types/crafting";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";

interface CraftRouteRowProps {
  entry: ResolvedCraftStep;
  state: RowState;
  showChip: boolean;
  /** It makes a tool later rows need (a runed rod). */
  makesTool: boolean;
  /** Say what the item does under its name (Engineering). */
  showEffect: boolean;
  /** Links each recipe name to its full recipe. */
  profession: CraftingProfession;
  professionLabel: string;
  place: CraftPlace;
  priceBook: PriceBook | null;
}

/** One recipe on the route: a card on phones, a 4-column row from `sm` up, with tool and note underneath. */
export default function CraftRouteRow({ entry, state, showChip, makesTool, showEffect, profession, professionLabel, place, priceBook }: CraftRouteRowProps) {
  const { step, recipe, crafts, learn } = entry;
  return (
    <li
      id={`craft-${step.from}`}
      aria-current={state === "current" ? "step" : undefined}
      className={clsx("p-3 space-y-2 scroll-mt-24", rowStateClass(state))}
    >
      <div className={CRAFT_ROW_GRID}>
        <div className="space-y-1 min-w-0">
          <p className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-muted px-2 py-0.5 text-sm font-semibold tabular-nums">
              {step.from}–{step.to}
            </span>
            <RecipeRef profession={profession} spell={recipe.spell} name={recipe.name} className="inline-flex items-center gap-2 font-medium">
              <GameIcon icon={recipeIcon(recipe)} size={24} alt="" />
              {recipe.name}
            </RecipeRef>
            {state === "current" ? (
              <span className="rounded bg-primary px-1.5 py-0.5 text-xs text-primary-foreground">You are here</span>
            ) : null}
            {showChip && step.confidence === "unconfirmed" ? <ProvenanceBadge provenance={PROVENANCE.unconfirmed} /> : null}
            {sourceUnknown(recipe) ? <SourceUnknownChip /> : null}
          </p>
          {showEffect ? <CraftEffectLine recipe={recipe} file={place.file} professionLabel={professionLabel} /> : null}
          <CraftColorsLine recipe={recipe} />
        </div>
        <p className="text-sm">
          <span className="sm:hidden text-muted-foreground">Make about </span>
          <span className="hidden sm:inline">×</span>
          <span className="font-semibold tabular-nums">{crafts}</span>
        </p>
        <div>
          <p className="sm:hidden text-xs text-muted-foreground">{crafts > 1 ? "Materials in all" : "Each craft takes"}</p>
          <CraftReagents reagents={recipe.reagents} place={place} professionLabel={professionLabel} crafts={crafts} priceBook={priceBook} />
        </div>
        <div>
          <p className="sm:hidden text-xs text-muted-foreground">Learn</p>
          <CraftLearnLine learn={learn} professionLabel={professionLabel} place={place} />
        </div>
      </div>
      {/* Done rows are history — what they cost no longer matters. */}
      {state === "done" ? null : entry.sale ? <CraftRowProfit entry={entry} sale={entry.sale} /> : <CraftRowCost entry={entry} />}
      {recipe.tool || makesTool || step.note ? (
        <div className="space-y-1 text-xs text-muted-foreground">
          {makesTool ? <p className="font-medium text-foreground">Tool — make one, keep it in your bags.</p> : null}
          {recipe.tool ? <p>Needs a {recipe.tool.name} in your bags.</p> : null}
          {step.note ? <p>{step.note}</p> : null}
        </div>
      ) : null}
    </li>
  );
}
