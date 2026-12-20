import { RECIPE_SKILL_COLORS, RECIPES_TEXT } from "@mygamingassistant/api-client/wow/data/recipes/recipesConfig";
import type { RecipeEntry } from "@mygamingassistant/api-client/wow/types/recipes/recipeEntry";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { RECIPES_TEST_IDS } from "../../../constants/wowRecipes";

/** "Learn at 75 · Yellow 90 · Green 102 · Gray 115": only the numbers the data has. The words carry the colours. */
export default function RecipeSkillColors({ entry }: { entry: Pick<RecipeEntry, "skill" | "yellow" | "green" | "grey"> }) {
  const { colors, fontSize } = useTheme();
  const parts = [`${RECIPES_TEXT.learnAt} ${entry.skill}`];
  for (const { key, label } of RECIPE_SKILL_COLORS) {
    const value = entry[key];
    if (value !== null) parts.push(`${label} ${value}`);
  }
  return (
    <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={RECIPES_TEST_IDS.skillColors}>
      {parts.join(" · ")}
    </Text>
  );
}
