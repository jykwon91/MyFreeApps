import { Pickaxe } from "lucide-react";
import { Link } from "react-router-dom";
import { FARM_TEXT } from "@/games/wow-forever/data/farm/farmConfig";
import { farmHref } from "@/games/wow-forever/lib/recipes/farmHref";
import type { RecipeEntry } from "@/games/wow-forever/types/recipes/recipeEntry";

/** From an open recipe to where each of its materials drops. */
export default function RecipeFarmLink({ entry }: { entry: Pick<RecipeEntry, "key"> }) {
  return (
    <Link to={farmHref(entry)} className="flex min-h-[44px] items-center gap-2 rounded-md py-1 text-sm hover:bg-muted/40">
      <Pickaxe className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
      <span>
        <span className="block text-primary underline-offset-2">{FARM_TEXT.rowLink}</span>
        <span className="block text-xs text-muted-foreground">{FARM_TEXT.rowLinkHint}</span>
      </span>
    </Link>
  );
}
