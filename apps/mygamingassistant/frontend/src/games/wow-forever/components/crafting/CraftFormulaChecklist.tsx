import type { CraftPlace } from "@mygamingassistant/api-client/wow/types/craftPlace";
import { CRAFT_PRICES_COPY } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftPricesCopy";
import { formulaLearnLine, formulaName } from "@mygamingassistant/api-client/wow/crafting/formulaText";
import type { CraftRecipe } from "@mygamingassistant/api-client/wow/types/crafting";
import GameIcon from "@/games/wow-forever/components/shared/GameIcon";
import { itemIcon, recipeIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIcons";
import type { WowIcon } from "@mygamingassistant/api-client/wow/types/icons/wowIcon";

interface CraftFormulaChecklistProps {
  title: string;
  formulas: readonly CraftRecipe[];
  known: ReadonlySet<number>;
  /** Patterns the guide's route already uses: counted as yours, can't be unticked. */
  assumed: ReadonlySet<number>;
  onToggle: (spell: number, known: boolean) => void;
  place: CraftPlace;
}

/** The Pattern / Formula item's own icon, as the name is the item's; else the recipe's. */
function formulaIcon(recipe: CraftRecipe): WowIcon | null {
  if (recipe.learn.source !== "item") return recipeIcon(recipe);
  return itemIcon(recipe.learn.itemId);
}

/**
 * Patterns / Formulas (and quest / NPC recipes) you own, plus the ones the guide's own
 * route uses. Only these join the cheapest route — any other recipe you'd have to go
 * and get isn't "cheapest" until you have it.
 */
export default function CraftFormulaChecklist({ title, formulas, known, assumed, onToggle, place }: CraftFormulaChecklistProps) {
  if (!formulas.length) return null;
  return (
    <fieldset className="space-y-1 min-w-0">
      <legend className="text-sm font-medium">{title}</legend>
      <p className="text-xs text-muted-foreground">{CRAFT_PRICES_COPY.formulasNote}</p>
      <ul className="space-y-1">
        {formulas.map((recipe) => (
          <li key={recipe.spell}>
            <label className="flex items-start gap-3 min-h-[44px] py-1 cursor-pointer">
              <input
                type="checkbox"
                className="mt-1 h-5 w-5 shrink-0"
                checked={known.has(recipe.spell) || assumed.has(recipe.spell)}
                disabled={assumed.has(recipe.spell)}
                onChange={(e) => onToggle(recipe.spell, e.target.checked)}
              />
              <GameIcon icon={formulaIcon(recipe)} size={24} alt="" />
              <span className="min-w-0 break-words">
                <span className="block text-sm">{formulaName(recipe)}</span>
                <span className="block text-xs text-muted-foreground">
                  {assumed.has(recipe.spell) ? CRAFT_PRICES_COPY.formulaInRoute : ""}
                  {formulaLearnLine(recipe, place)}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}
