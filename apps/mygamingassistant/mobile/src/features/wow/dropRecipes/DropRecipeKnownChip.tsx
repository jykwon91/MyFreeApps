import { DROP_RECIPES_TEXT } from "@mygamingassistant/api-client/wow/data/dropRecipes/dropRecipesConfig";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { DROP_RECIPES_TEST_IDS } from "../../../constants/wowDropRecipes";

/** "Known" in words beside the name, so a recipe the character has doesn't rely on colour. The card's label says it to a screen reader. */
export default function DropRecipeKnownChip() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View
      style={{ paddingHorizontal: spacing.sm, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.muted }}
      testID={DROP_RECIPES_TEST_IDS.knownChip}
    >
      <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.foreground }}>{DROP_RECIPES_TEXT.knownBadge}</Text>
    </View>
  );
}
