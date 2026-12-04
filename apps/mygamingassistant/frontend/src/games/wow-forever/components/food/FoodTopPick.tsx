import FoodDetailLink from "@/games/wow-forever/components/food/FoodDetailLink";
import FoodPriceLine from "@/games/wow-forever/components/food/FoodPriceLine";
import FoodChips from "@/games/wow-forever/components/food/FoodChips";
import FoodSameAs from "@/games/wow-forever/components/food/FoodSameAs";
import type { FoodActivity } from "@mygamingassistant/api-client/wow/food/foodActivities";
import { whyLine } from "@mygamingassistant/api-client/wow/food/foodText";
import type { FoodPick } from "@mygamingassistant/api-client/wow/food/rankFoods";

interface FoodTopPickProps {
  pick: FoodPick;
  activity: FoodActivity;
  /** "a level 35 Warrior" — who it's best for. */
  who: string;
}

/** The answer: what to cook, and one line on why. */
export default function FoodTopPick({ pick, activity, who }: FoodTopPickProps) {
  return (
    <section aria-labelledby="food-top-pick" className="rounded-xl border-2 border-primary bg-card p-5 space-y-2">
      <p className="text-xs font-medium uppercase tracking-wide text-primary">Best pick</p>
      <h2 id="food-top-pick" className="text-xl font-semibold">
        <FoodDetailLink food={pick.food} />
      </h2>
      <p className="text-sm">{whyLine(pick, activity, who)}</p>
      <FoodChips pick={pick} />
      <FoodPriceLine food={pick.food} />
      <FoodSameAs foods={pick.sameAs} />
    </section>
  );
}
