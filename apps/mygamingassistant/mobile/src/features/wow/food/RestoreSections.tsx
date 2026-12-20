import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { restoreChoices, usesMana } from "@mygamingassistant/api-client/wow/food/restoreOptions";
import { auctionCopper } from "@mygamingassistant/api-client/wow/prices/auctionPrices";
import type { FoodPageData } from "@mygamingassistant/api-client/wow/types/foodPageData";
import { useTheme } from "@platform/mobile";
import { useMemo } from "react";
import { View } from "react-native";
import RestoreSection from "./RestoreSection";

interface RestoreSectionsProps {
  data: FoodPageData;
  level: number;
  classId: WowClassId;
}

/** Food, and for a class with mana Drink under it: a Mage's free one first, then more ways to get it. */
export default function RestoreSections({ data, level, classId }: RestoreSectionsProps) {
  const { spacing } = useTheme();
  const [{ faction }] = usePlayerSettings();
  const { prices } = useAuctionPrices();
  const { food, drink } = useMemo(() => {
    const input = { level, faction, auctionCopper: (id: number) => auctionCopper(prices, id), sourcesOf: (id: number) => data.sources.reagent(id) };
    return {
      food: restoreChoices("food", data.consumables, data.foods, input),
      drink: restoreChoices("drink", data.consumables, data.foods, input),
    };
  }, [data, level, faction, prices]);
  return (
    <View style={{ gap: spacing.lg }}>
      <RestoreSection choices={food} faction={faction} sources={data.sources} track="food" />
      {usesMana(classId) ? <RestoreSection choices={drink} faction={faction} sources={data.sources} track="drink" /> : null}
    </View>
  );
}
