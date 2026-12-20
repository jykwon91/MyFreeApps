import { DROP_RECIPES_TEXT } from "@mygamingassistant/api-client/wow/data/dropRecipes/dropRecipesConfig";
import { auctionHouseHref } from "@mygamingassistant/api-client/wow/lib/ask/askGuideLinks";
import { playerPriceFaction } from "@mygamingassistant/api-client/wow/prices/priceFaction";
import type { DropRecipe } from "@mygamingassistant/api-client/wow/types/dropRecipes/dropRecipe";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { DROP_RECIPES_TEST_IDS } from "../../../constants/wowDropRecipes";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";

interface DropRecipeTradeLineProps {
  recipe: DropRecipe;
  faction: PlayerFaction;
}

/** Bind on pickup: loot it yourself. Tradeable: a link to its price on your faction's Auction House. */
export default function DropRecipeTradeLine({ recipe, faction }: DropRecipeTradeLineProps) {
  const { colors, fontSize } = useTheme();
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  if (recipe.bindOnPickup) {
    return (
      <Text style={muted} testID={DROP_RECIPES_TEST_IDS.trade}>
        {DROP_RECIPES_TEXT.bindOnPickup}
      </Text>
    );
  }
  return (
    <View testID={DROP_RECIPES_TEST_IDS.trade}>
      <Text style={muted}>{recipe.random && !recipe.bestChance ? DROP_RECIPES_TEXT.randomTradeable : DROP_RECIPES_TEXT.tradeable}</Text>
      <WowLink href={auctionHouseHref(recipe.item.name, playerPriceFaction(faction))}>
        {(open) => <TextLink isSmall label={DROP_RECIPES_TEXT.checkAuctionHouse} onPress={open} />}
      </WowLink>
    </View>
  );
}
