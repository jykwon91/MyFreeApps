import { learnAt, skillColors, sourceUnknown } from "@mygamingassistant/api-client/wow/crafting/craftRoute";
import { transmutes } from "@mygamingassistant/api-client/wow/crafting/transmutes";
import { TRANSMUTES_TEXT } from "@mygamingassistant/api-client/wow/data/professions/crafting/transmutesText";
import { recipeIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { CraftPlace } from "@mygamingassistant/api-client/wow/types/craftPlace";
import type { CraftingProfession, CraftRecipe, TrainerSkills } from "@mygamingassistant/api-client/wow/types/crafting";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PROFESSIONS_TEST_IDS } from "../../../constants/wowProfessions";
import RecipeChips from "../shared/RecipeChips";
import SkillColorsLine from "../shared/SkillColorsLine";
import { useWowIconFileContext } from "../shared/wowIconFileContext";
import CraftLearnLine from "./CraftLearnLine";
import CraftReagentLines from "./CraftReagentLines";
import RecipeNameLink from "./RecipeNameLink";

interface CraftTransmuteListProps {
  recipes: readonly CraftRecipe[];
  trainerSkills: TrainerSkills;
  profession: CraftingProfession;
  professionLabel: string;
  place: CraftPlace;
}

/** Alchemy's Transmute recipes: not on the route, listed so you know which exist and how to learn them. */
export default function CraftTransmuteList({ recipes, trainerSkills, profession, professionLabel, place }: CraftTransmuteListProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const icons = useWowIconFileContext();
  const list = transmutes(recipes);
  if (list.length === 0) return null;
  return (
    <View style={{ gap: spacing.sm }} testID={PROFESSIONS_TEST_IDS.transmutes}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
        {TRANSMUTES_TEXT.title}
      </Text>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{TRANSMUTES_TEXT.intro}</Text>
      {list.map((recipe) => (
        <View key={recipe.spell} style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border }}>
          <RecipeNameLink icon={icons ? recipeIcon(recipe, icons) : null} name={recipe.name} profession={profession} />
          <RecipeChips sourceUnknown={sourceUnknown(recipe)} spec={null} />
          <SkillColorsLine levels={skillColors(recipe)} />
          <CraftReagentLines place={place} priceBook={null} professionLabel={professionLabel} reagents={recipe.reagents} />
          <CraftLearnLine learn={learnAt(recipe, trainerSkills)} place={place} professionLabel={professionLabel} />
        </View>
      ))}
    </View>
  );
}
