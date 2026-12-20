import FoodDetailLink from "@/games/wow-forever/components/food/FoodDetailLink";
import FoodPriceLine from "@/games/wow-forever/components/food/FoodPriceLine";
import FoodChips from "@/games/wow-forever/components/food/FoodChips";
import FoodSameAs from "@/games/wow-forever/components/food/FoodSameAs";
import type { FoodActivity } from "@mygamingassistant/api-client/wow/food/foodActivities";
import { foodEffect } from "@mygamingassistant/api-client/wow/food/foodText";
import type { FoodPick } from "@mygamingassistant/api-client/wow/food/rankFoods";

export default function FoodRunnerUpRow({ pick, activity }: { pick: FoodPick; activity: FoodActivity }) {
  return (
    <li className="rounded-lg border bg-card p-3 space-y-1.5">
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-medium">
          <FoodDetailLink food={pick.food} />
        </span>
        <span className="text-sm text-muted-foreground">{foodEffect(pick, activity)}</span>
      </p>
      <FoodChips pick={pick} />
      <FoodPriceLine food={pick.food} />
      <FoodSameAs foods={pick.sameAs} />
    </li>
  );
}
