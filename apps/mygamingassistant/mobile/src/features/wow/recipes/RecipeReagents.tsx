import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { CraftReagent } from "@mygamingassistant/api-client/wow/types/crafting";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { RECIPE_REAGENT_ICON_SIZE, RECIPES_TEST_IDS } from "../../../constants/wowRecipes";
import GameIcon from "../shared/GameIcon";

interface RecipeReagentsProps {
  reagents: readonly CraftReagent[];
  icons: WowIconFile | null;
}

/** What goes in, each with its item icon: "[icon] Silk Cloth ×3  [icon] Fine Thread". */
export default function RecipeReagents({ reagents, icons }: RecipeReagentsProps) {
  const { colors, spacing, fontSize } = useTheme();
  if (reagents.length === 0) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: spacing.md, rowGap: spacing.xs }} testID={RECIPES_TEST_IDS.reagents}>
      {reagents.map((reagent) => (
        <View
          accessible
          accessibilityLabel={`${reagent.count} ${reagent.name}`}
          key={reagent.id}
          style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}
        >
          <GameIcon icon={icons ? itemIcon(reagent.id, icons) : null} kind="item" size={RECIPE_REAGENT_ICON_SIZE} />
          <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>
            {reagent.name}
            {reagent.count > 1 ? ` ×${reagent.count}` : ""}
          </Text>
        </View>
      ))}
    </View>
  );
}
