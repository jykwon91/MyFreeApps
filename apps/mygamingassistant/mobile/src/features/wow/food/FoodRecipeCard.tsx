import { cookingSkillGap } from "@mygamingassistant/api-client/wow/food/foodText";
import { hasSources, skillLine, unknownSource } from "@mygamingassistant/api-client/wow/food/recipeSources";
import type { FoodRecord } from "@mygamingassistant/api-client/wow/types/food";
import type { ItemSources } from "@mygamingassistant/api-client/wow/types/recipeSources";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { FOOD_MESSAGES, FOOD_TEST_IDS } from "../../../constants/wowFood";
import SectionCard from "../shared/SectionCard";
import FoodItemName from "./FoodItemName";
import FoodSourceList from "./FoodSourceList";
import FoodTrainerNote from "./FoodTrainerNote";

interface FoodRecipeCardProps {
  food: FoodRecord;
  sources: ItemSources;
  /** Cooking skill to learn it (the recipe item's, or the Classic trainer's). */
  learnAt: number | null;
  cookingSkill: number | null;
  faction: PlayerFaction;
  zoneId: number | null;
  level: number | null;
}

/** How to learn the recipe: the skill it takes and where the recipe comes from. */
export default function FoodRecipeCard({ food, sources, learnAt, cookingSkill, faction, zoneId, level }: FoodRecipeCardProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { learn } = food;
  const recipeId = learn.recipeItem ?? food.id;
  return (
    <View testID={FOOD_TEST_IDS.recipe}>
      <SectionCard title={FOOD_MESSAGES.learnRecipe}>
        <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>
          {skillLine(learnAt, learn.greenAt, learn.greyAt)}
          {cookingSkill === null ? null : <Text style={{ color: colors.mutedForeground }}> · {cookingSkillGap(cookingSkill, learnAt)}</Text>}
        </Text>
        {learn.source === "trainer" ? (
          <FoodTrainerNote />
        ) : (
          <View style={{ gap: spacing.md }}>
            {learn.recipeItem !== null && learn.recipe ? (
              <View>
                <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{FOOD_MESSAGES.needsItem}</Text>
                <FoodItemName itemId={learn.recipeItem} name={learn.recipe} />
              </View>
            ) : (
              <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{FOOD_MESSAGES.needsRecipe}</Text>
            )}
            {hasSources(sources) ? (
              <FoodSourceList faction={faction} level={level} sources={sources} zoneId={zoneId} />
            ) : (
              <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{unknownSource(recipeId, "the recipe")}</Text>
            )}
          </View>
        )}
      </SectionCard>
    </View>
  );
}
