import { describeRestores, learnLabel, pickKindLabel } from "@mygamingassistant/api-client/wow/food/foodText";
import type { FoodPick } from "@mygamingassistant/api-client/wow/food/rankFoods";

const CHIP = "inline-block rounded border px-1.5 py-0.5 text-xs text-muted-foreground";

/** How to learn it, what it heals / restores, and whether it's a drink or a feast. */
export default function FoodChips({ pick }: { pick: FoodPick }) {
  const restores = describeRestores(pick.food);
  const kind = pickKindLabel(pick.food.kind);
  return (
    <span className="flex flex-wrap gap-1.5">
      <span className={CHIP}>{learnLabel(pick)}</span>
      {kind ? <span className={CHIP}>{kind}</span> : null}
      {restores ? <span className={CHIP}>{restores}</span> : null}
    </span>
  );
}
