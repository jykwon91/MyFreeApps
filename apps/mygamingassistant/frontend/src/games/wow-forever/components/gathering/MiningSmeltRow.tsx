import CraftColorsLine from "@/games/wow-forever/components/crafting/CraftColorsLine";
import SourceUnknownChip from "@/games/wow-forever/components/crafting/SourceUnknownChip";
import { sourceUnknown } from "@mygamingassistant/api-client/wow/crafting/craftRoute";
import ItemCountList from "@/games/wow-forever/components/shared/ItemCountList";
import GameIcon from "@/games/wow-forever/components/shared/GameIcon";
import { recipeIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIcons";
import type { SmeltRecipe } from "@mygamingassistant/api-client/wow/types/crafting";

interface MiningSmeltRowProps {
  recipe: SmeltRecipe;
  /** "at a Forge" — where it's cast; "" for a camp item. */
  where: string;
}

/**
 * One smelt (or camp item): what it takes, where it's cast, and its colours.
 * A recipe Forever added that no Classic trainer teaches gets "Source unknown",
 * never a learn skill — its colours (from the client) still show.
 */
export default function MiningSmeltRow({ recipe, where }: MiningSmeltRowProps) {
  const unknown = sourceUnknown(recipe);
  return (
    <li className="p-3 space-y-0.5">
      <p className="flex flex-wrap items-center gap-x-2 font-medium">
        <GameIcon icon={recipeIcon(recipe)} size={24} alt="" />
        {recipe.name}
        {unknown && <SourceUnknownChip />}
      </p>
      <p className="text-sm text-muted-foreground">
        <ItemCountList items={recipe.reagents} separator=" + " />
        {!unknown && ` · learn at ${recipe.skill}`} {where}
      </p>
      <CraftColorsLine recipe={recipe} />
    </li>
  );
}
