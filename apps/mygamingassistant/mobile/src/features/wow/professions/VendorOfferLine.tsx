import { RECIPE_VENDOR_TEXT } from "@mygamingassistant/api-client/wow/data/recipeVendors/recipeVendorText";
import { stockLabel } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import { priceText } from "@mygamingassistant/api-client/wow/lib/recipeVendors/vendorText";
import type { VendorOffer } from "@mygamingassistant/api-client/wow/types/recipeVendors/vendorOffer";
import { Chip, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PROFESSION_CHIP_ICON_SIZE, PROFESSIONS_TEST_IDS } from "../../../constants/wowProfessions";
import GameIcon from "../shared/GameIcon";
import { useWowIconFileContext } from "../shared/wowIconFileContext";

/** "Recipe: Roast Raptor": learn at 175, its price, whether it is on your route, and a stock note when limited. */
export default function VendorOfferLine({ offer }: { offer: VendorOffer }) {
  const { colors, spacing, fontSize } = useTheme();
  const icons = useWowIconFileContext();
  const { recipe } = offer;
  const price = priceText(recipe.price);
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View style={{ gap: spacing.xs }} testID={PROFESSIONS_TEST_IDS.vendorOffer}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <GameIcon icon={icons ? itemIcon(recipe.itemId, icons) : null} kind="item" size={PROFESSION_CHIP_ICON_SIZE} />
        <Text style={{ flexShrink: 1, fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{recipe.name}</Text>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
        {recipe.skill !== null ? <Text style={muted}>{RECIPE_VENDOR_TEXT.learnAt(recipe.skill)}</Text> : null}
        {price ? <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{price}</Text> : null}
        {recipe.onRoute ? <Chip label={RECIPE_VENDOR_TEXT.onRoute} /> : null}
        {offer.limited ? <Chip label={RECIPE_VENDOR_TEXT.limited(stockLabel(offer))} /> : null}
      </View>
    </View>
  );
}
