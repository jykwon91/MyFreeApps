import { DROP_RECIPE_SOURCE_LABELS } from "@mygamingassistant/api-client/wow/data/dropRecipes/dropRecipesConfig";
import type { DropRecipeSource } from "@mygamingassistant/api-client/wow/types/dropRecipes/dropRecipeSource";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { DROP_RECIPES_TEST_IDS } from "../../../constants/wowDropRecipes";

/** "Open world", "Dungeon", "Raid", "Random drop": each kind of place the recipe drops, as a small tag. The words say it, not a colour. */
export default function DropRecipeSourceTags({ sources }: { sources: readonly DropRecipeSource[] }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
      {sources.map((source) => (
        <View
          key={source}
          style={{ paddingHorizontal: spacing.sm, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.muted }}
          testID={DROP_RECIPES_TEST_IDS.source}
        >
          <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{DROP_RECIPE_SOURCE_LABELS[source]}</Text>
        </View>
      ))}
    </View>
  );
}
