import type { CraftPlace } from "@/games/wow-forever/components/crafting/CraftLearnLine";
import { classicTeacherText } from "@mygamingassistant/api-client/wow/crafting/learnText";
import { matSummary } from "@mygamingassistant/api-client/wow/crafting/matSources";
import { hasSources } from "@mygamingassistant/api-client/wow/food/recipeSources";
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

/** "Skill 110 · Sold by Dalria, Astranaar (limited, 1)" / "About skill 285 · Quest: Sacred Cloth (Classic)" — or that nobody knows where yet. */
function learnLine(recipe: CraftRecipe, place: CraftPlace): string {
  const { learn } = recipe;
  if (learn.source === "quest" || learn.source === "npc") return `About skill ${recipe.yellow} · ${classicTeacherText(learn)}`;
  if (learn.source !== "item") return "";
  const skill = learn.estimated ? `About skill ${learn.skill}` : `Skill ${learn.skill}`;
  const sources = place.sources.recipe(learn.itemId);
  if (!hasSources(sources)) return `${skill} · Where it's sold isn't known yet`;
  return `${skill} · ${matSummary({ sources, madeBy: null }, place)}`;
}

function formulaName(recipe: CraftRecipe): string {
  if (recipe.learn.source !== "item") return recipe.name;
  return recipe.learn.item;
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
      <p className="text-xs text-muted-foreground">Tick the ones you've learned. The cheapest route can pick these, and the patterns the route already tells you to get.</p>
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
                  {assumed.has(recipe.spell) ? "In this guide's route — counted as yours · " : ""}
                  {learnLine(recipe, place)}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}
