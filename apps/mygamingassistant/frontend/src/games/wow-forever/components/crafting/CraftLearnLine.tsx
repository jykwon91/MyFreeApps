import { itemSkillText, learnText } from "@mygamingassistant/api-client/wow/crafting/learnText";
import ItemIcon from "@/games/wow-forever/components/shared/ItemIcon";
import FoodSourceList from "@/games/wow-forever/components/food/detail/FoodSourceList";
import RecipeBuyLines from "@/games/wow-forever/components/recipeVendors/RecipeBuyLines";
import type { CraftPlace } from "@mygamingassistant/api-client/wow/types/craftPlace";
import { hasSources, unknownSource } from "@mygamingassistant/api-client/wow/food/recipeSources";
import type { LearnAt } from "@mygamingassistant/api-client/wow/types/crafting";

interface CraftLearnLineProps {
  learn: LearnAt;
  professionLabel: string;
  place: CraftPlace;
}

/** How to learn a route recipe; a Pattern / Formula opens to where it's sold or dropped. */
export default function CraftLearnLine({ learn, professionLabel, place }: CraftLearnLineProps) {
  if (learn.kind !== "item") return <p className="text-sm">{learnText(learn, professionLabel)}</p>;

  const sources = place.sources.recipe(learn.itemId);
  return (
    <div className="space-y-1">
      <RecipeBuyLines buys={[{ itemId: learn.itemId, name: learn.item, sources }]} place={place.vendors} />
      <details className="text-sm group">
        <summary className="cursor-pointer min-h-[44px] sm:min-h-0 py-1 marker:text-muted-foreground">
          <ItemIcon itemId={learn.itemId} />
          <span className="font-medium">{learn.item}</span> <span className="text-muted-foreground">({itemSkillText(learn)})</span>
        </summary>
        <div className="pt-2 space-y-1">
          {hasSources(sources) ? (
            <FoodSourceList sources={sources} faction={place.faction} zoneId={place.zoneId} level={place.level} />
          ) : (
            <p className="text-sm text-muted-foreground">{unknownSource(learn.itemId, "it")}</p>
          )}
        </div>
      </details>
    </div>
  );
}
