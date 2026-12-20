import { DETAIL_SECTION } from "@/games/wow-forever/components/food/detail/detailStyles";
import { cookingSpotText } from "@mygamingassistant/api-client/wow/food/foodText";
import type { FoodFocus } from "@mygamingassistant/api-client/wow/types/food";

/** The Forever client says what each recipe must be cooked at. */
export default function FoodCookingSpot({ focus }: { focus: FoodFocus | null }) {
  return (
    <section aria-labelledby="food-cook-at" className={DETAIL_SECTION}>
      <h2 id="food-cook-at" className="text-base font-semibold">
        Where to cook it
      </h2>
      <p className="text-sm">{cookingSpotText(focus)}</p>
    </section>
  );
}
