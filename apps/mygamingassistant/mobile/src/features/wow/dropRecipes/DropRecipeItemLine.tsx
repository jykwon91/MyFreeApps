import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { DropRecipe } from "@mygamingassistant/api-client/wow/types/dropRecipes/dropRecipe";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { DROP_RECIPE_ITEM_ICON_SIZE, DROP_RECIPES_MESSAGES } from "../../../constants/wowDropRecipes";
import ItemNameLink from "../items/ItemNameLink";
import GameIcon from "../shared/GameIcon";
import ProvenanceBadge from "../shared/ProvenanceBadge";

interface DropRecipeItemLineProps {
  item: DropRecipe["item"];
  icons: WowIconFile | null;
}

/** "Recipe item: [icon] Formula: Enchant Bracer - Minor Spirit (Classic)": the name opens the item's details. */
export default function DropRecipeItemLine({ item, icons }: DropRecipeItemLineProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm }}>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{DROP_RECIPES_MESSAGES.recipeItem}:</Text>
      <GameIcon icon={icons ? itemIcon(item.id, icons) : null} kind="item" size={DROP_RECIPE_ITEM_ICON_SIZE} />
      <ItemNameLink itemId={item.id} name={item.name} />
      <ProvenanceBadge provenance={PROVENANCE.classic} />
    </View>
  );
}
