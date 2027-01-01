import { CAMP_OBJECTS_TEXT } from "@mygamingassistant/api-client/wow/data/professions/crafting/campObjectsText";
import { campRecipes } from "@mygamingassistant/api-client/wow/lib/campObjects/campRecipes";
import type { CraftPlace } from "@mygamingassistant/api-client/wow/types/craftPlace";
import type { CraftRecipe } from "@mygamingassistant/api-client/wow/types/crafting";
import { useTheme } from "@platform/mobile";
import { useMemo } from "react";
import { Text, View } from "react-native";
import { PROFESSIONS_TEST_IDS } from "../../../constants/wowProfessions";
import SectionCard from "../shared/SectionCard";
import CampObjectCard from "./CampObjectCard";

interface CampObjectsSectionProps {
  recipes: readonly CraftRecipe[];
  place: CraftPlace;
  professionLabel: string;
}

/** "Camp objects": the campfire objects this profession builds (Spinning Wheel, Arcane Salvager). */
export default function CampObjectsSection({ recipes, place, professionLabel }: CampObjectsSectionProps) {
  const { colors, spacing, fontSize } = useTheme();
  const camp = useMemo(() => campRecipes(recipes), [recipes]);
  if (camp.length === 0) return null;
  return (
    <SectionCard title={CAMP_OBJECTS_TEXT.title}>
      <View style={{ gap: spacing.md }} testID={PROFESSIONS_TEST_IDS.camp}>
        <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{CAMP_OBJECTS_TEXT.intro}</Text>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{CAMP_OBJECTS_TEXT.levelNote}</Text>
        {camp.map((recipe) => (
          <CampObjectCard key={recipe.spell} place={place} professionLabel={professionLabel} recipe={recipe} />
        ))}
      </View>
    </SectionCard>
  );
}
