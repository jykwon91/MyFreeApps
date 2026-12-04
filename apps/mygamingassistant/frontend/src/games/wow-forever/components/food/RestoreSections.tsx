import { useMemo } from "react";
import RestoreSection from "@/games/wow-forever/components/food/RestoreSection";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { CONSUMABLES } from "@mygamingassistant/api-client/wow/data/food/consumableData";
import { FOODS } from "@mygamingassistant/api-client/wow/data/food/foodData";
import { reagentSourcesFor } from "@mygamingassistant/api-client/wow/data/food/recipeSourceData";
import { restoreChoices, usesMana } from "@mygamingassistant/api-client/wow/food/restoreOptions";
import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { auctionCopper } from "@mygamingassistant/api-client/wow/prices/auctionPrices";

interface RestoreSectionsProps {
  level: number;
  classId: WowClassId;
}

/** Food, and for a class with mana Drink beside it: a Mage's free one first, then more ways to get it. */
export default function RestoreSections({ level, classId }: RestoreSectionsProps) {
  const [{ faction }] = usePlayerSettings();
  const { prices } = useAuctionPrices();
  const mana = usesMana(classId);
  const { food, drink } = useMemo(() => {
    const input = { level, faction, auctionCopper: (id: number) => auctionCopper(prices, id), sourcesOf: reagentSourcesFor };
    return {
      food: restoreChoices("food", CONSUMABLES, FOODS, input),
      drink: restoreChoices("drink", CONSUMABLES, FOODS, input),
    };
  }, [level, faction, prices]);
  return (
    <div className={mana ? "grid gap-4 md:grid-cols-2" : "grid gap-4"} data-testid="restore-sections">
      <RestoreSection track="food" choices={food} faction={faction} />
      {mana ? <RestoreSection track="drink" choices={drink} faction={faction} /> : null}
    </div>
  );
}
