import { Link, useLocation, useParams } from "react-router-dom";
import EmptyStateNote from "@/games/wow-forever/components/shared/EmptyStateNote";
import FoodCookingSpot from "@/games/wow-forever/components/food/detail/FoodCookingSpot";
import FoodPriceSection from "@/games/wow-forever/components/food/detail/FoodPriceSection";
import FoodEffectSection from "@/games/wow-forever/components/food/detail/FoodEffectSection";
import FoodReagentsSection from "@/games/wow-forever/components/food/detail/FoodReagentsSection";
import FoodRecipeSection from "@/games/wow-forever/components/food/detail/FoodRecipeSection";
import { DETAIL_CHIP, DETAIL_LINK } from "@/games/wow-forever/components/food/detail/detailStyles";
import { FACTION_NAME } from "@mygamingassistant/api-client/wow/data/factionNames";
import ItemIcon from "@/games/wow-forever/components/shared/ItemIcon";
import NoteParagraphs from "@/games/wow-forever/components/shared/NoteParagraphs";
import WowPageHeader from "@/games/wow-forever/components/shared/WowPageHeader";
import { foodDetailSourcesParagraph } from "@mygamingassistant/api-client/wow/data/food/foodNoteCopy";
import { FOOD_DATA_BUILD, FOODS, TRAINER_SKILLS } from "@mygamingassistant/api-client/wow/data/food/foodData";
import { RECIPE_SOURCE_DATA, recipeSourcesFor } from "@mygamingassistant/api-client/wow/data/food/recipeSourceData";
import { FOOD_KIND_LABEL } from "@mygamingassistant/api-client/wow/food/foodText";
import { getItSummary } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { useFoodPickerSettings } from "@mygamingassistant/api-client/wow/hooks/useFoodPickerSettings";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";

/** /wow-forever/food/:foodId: one food. What it does, how to learn it, buy or cook, what goes in it, where to cook it. */
export default function WowFoodDetailPage() {
  const { foodId } = useParams();
  const { search } = useLocation();
  // The level asked about on What should I eat? — maybe someone else's: farm for that level.
  const [{ cookingSkill, level }] = useFoodPickerSettings();
  const [{ faction, zoneId }] = usePlayerSettings();
  const backTo = `/wow-forever/food${search}`;
  const food = FOODS.find((f) => String(f.id) === foodId);

  if (!food) {
    return (
      <div className="p-4 sm:p-8 space-y-6 max-w-4xl">
        <WowPageHeader title="Food not found" subtitle="" backTo={backTo} backLabel="Back to What should I eat?" />
        <EmptyStateNote message="There's no food with that link. Pick one from What should I eat?" />
        <Link to={backTo} className={DETAIL_LINK}>
          Back to What should I eat?
        </Link>
      </div>
    );
  }

  const sources = recipeSourcesFor(food.id);
  const learnAt = food.learn.skill ?? TRAINER_SKILLS[String(food.id)] ?? null;
  return (
    <div className="p-4 sm:p-8 space-y-4 max-w-4xl">
      <WowPageHeader
        title={food.name}
        icon={<ItemIcon itemId={food.id} size={32} />}
        subtitle={getItSummary(food, sources, faction, zoneId)}
        backTo={backTo}
        backLabel="Back to What should I eat?"
      />
      <p className="flex flex-wrap gap-1.5">
        <span className={DETAIL_CHIP}>{FOOD_KIND_LABEL[food.kind]}</span>
        <span className={DETAIL_CHIP}>Eat at level {food.level}</span>
      </p>
      <FoodEffectSection food={food} />
      <FoodRecipeSection
        food={food}
        sources={sources}
        learnAt={learnAt}
        cookingSkill={cookingSkill}
        faction={faction}
        zoneId={zoneId}
        level={level}
      />
      <FoodPriceSection food={food} />
      <FoodReagentsSection reagents={food.reagents} faction={faction} zoneId={zoneId} level={level} />
      <FoodCookingSpot focus={food.focus} />
      <aside className="rounded-xl border bg-card p-4 space-y-2 text-xs text-muted-foreground">
        <p>
          {FACTION_NAME[faction]} vendors and quests are listed first.{" "}
          <Link to="/wow-forever/map" className="text-primary underline-offset-2 hover:underline">
            Change your faction on the World Map
          </Link>
          .
        </p>
        <NoteParagraphs paragraphs={[foodDetailSourcesParagraph(RECIPE_SOURCE_DATA.split("@")[0], FOOD_DATA_BUILD)]} />
      </aside>
    </div>
  );
}
