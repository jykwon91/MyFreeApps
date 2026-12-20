import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import { hasSources, unknownSource } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { auctionPriceTag } from "@mygamingassistant/api-client/wow/prices/auctionPriceTag";
import type { SourceLookup } from "@mygamingassistant/api-client/wow/data/sourceDecode";
import type { FoodReagent } from "@mygamingassistant/api-client/wow/types/food";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { FOOD_TEST_IDS } from "../../../constants/wowFood";
import PriceValue from "../prices/PriceValue";
import FoodItemName from "./FoodItemName";
import FoodSourceList from "./FoodSourceList";

interface FoodReagentRowProps {
  reagent: FoodReagent;
  sources: SourceLookup;
  faction: PlayerFaction;
  zoneId: number | null;
  level: number | null;
}

/** "1× Stringy Vulture Meat", its auction price (once the prices are in), and where to get it. */
export default function FoodReagentRow({ reagent, sources, faction, zoneId, level }: FoodReagentRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { prices } = useAuctionPrices();
  const found = sources.reagent(reagent.id);
  const price = prices ? auctionPriceTag(prices, reagent.id, reagent.count) : null;
  return (
    <View style={{ gap: spacing.sm, paddingTop: spacing.md, borderTopWidth: 1, borderColor: colors.border }} testID={FOOD_TEST_IDS.reagent}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{reagent.count}×</Text>
        <View style={{ flexShrink: 1 }}>
          <FoodItemName itemId={reagent.id} name={reagent.name} />
        </View>
      </View>
      {price ? <PriceValue copper={price.copper} suffix={price.suffix} /> : null}
      {hasSources(found) ? (
        <FoodSourceList faction={faction} level={level} preferEasySources sources={found} zoneId={zoneId} />
      ) : (
        <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{unknownSource(reagent.id, "it")}</Text>
      )}
    </View>
  );
}
