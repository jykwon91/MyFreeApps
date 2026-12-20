import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { RECIPES_MESSAGES, RECIPES_TEST_IDS } from "../../../constants/wowRecipes";

/** What the list says before there is anything to list: how to ask for recipes. */
export default function RecipePrompt() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View
      style={{ padding: spacing.md, borderWidth: 1, borderStyle: "dashed", borderRadius: radius.md, borderColor: colors.border }}
      testID={RECIPES_TEST_IDS.prompt}
    >
      <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{RECIPES_MESSAGES.prompt}</Text>
    </View>
  );
}
