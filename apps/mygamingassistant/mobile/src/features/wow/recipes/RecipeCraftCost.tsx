import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import { materialsLabel } from "@mygamingassistant/api-client/wow/lib/itemPages/craftedPriceText";
import type { RecipeEntry } from "@mygamingassistant/api-client/wow/types/recipes/recipeEntry";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { RECIPES_MESSAGES, RECIPES_TEST_IDS } from "../../../constants/wowRecipes";
import { recipeCostLines } from "../../../utils/recipeCostLines";
import PriceStatusLine from "../prices/PriceStatusLine";
import ReagentLine from "../prices/ReagentLine";

/** What one craft costs at auction prices: each material's price, their sum, the made item beside it and which is cheaper. Mounted only for an open recipe. */
export default function RecipeCraftCost({ entry }: { entry: RecipeEntry }) {
  const { colors, spacing, fontSize } = useTheme();
  const { prices } = useAuctionPrices();
  const lines = prices ? recipeCostLines(entry, prices) : null;
  const note = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View style={{ gap: spacing.xs }} testID={RECIPES_TEST_IDS.craftCost}>
      <PriceStatusLine withoutPrices={RECIPES_MESSAGES.withoutPrices} />
      <ReagentLine reagents={entry.reagents} />
      {lines ? (
        <>
          <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>
            {materialsLabel(entry.makes?.count ?? 1)}: <Text style={{ fontWeight: "600" }}>{lines.materials}</Text>
          </Text>
          {lines.unpriced ? <Text style={note}>{RECIPES_MESSAGES.notCounted(lines.unpriced)}</Text> : null}
          {lines.buy ? <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{RECIPES_MESSAGES.buyOne(lines.buy)}</Text> : null}
          {lines.verdict ? <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{lines.verdict}</Text> : null}
        </>
      ) : null}
    </View>
  );
}
