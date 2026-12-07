import { RECIPE_COLOR_CAPTION } from "@mygamingassistant/api-client/wow/data/character/characterProfessionsConfig";
import { skillColorKey } from "@mygamingassistant/api-client/wow/gathering/skillColorKey";
import { otherRecipesLabel, recipeGroupHeading } from "@mygamingassistant/api-client/wow/lib/character/characterProfessions";
import type { KnownRecipeGroup } from "@mygamingassistant/api-client/wow/types/character/knownRecipeGroup";
import type { RecipeProfession } from "@mygamingassistant/api-client/wow/types/recipes/recipeProfession";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { CHARACTER_TEST_IDS } from "../../../../constants/wowCharacter";
import { useWowToneColors } from "../../../../hooks/useWowToneColors";
import CharacterCappedList from "./CharacterCappedList";
import CharacterRecipeName from "./CharacterRecipeName";
import CharacterToneDot from "./CharacterToneDot";

/** The known recipes, by colour when they can be coloured: a dot, the colour's word and a count, then the names. */
interface CharacterRecipeGroupsProps {
  groups: readonly KnownRecipeGroup[];
  /** What the Recipes page calls this profession, to link each name to it; null where it lists none. */
  profession: RecipeProfession | null;
}

export default function CharacterRecipeGroups({ groups, profession }: CharacterRecipeGroupsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const tones = useWowToneColors();
  const coloured = groups.some((group) => group.color !== null);
  return (
    <View style={{ gap: spacing.md }}>
      {coloured ? <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{RECIPE_COLOR_CAPTION}</Text> : null}
      {groups.map((group) => (
        <View key={group.color ?? "other"} style={{ gap: spacing.xs }} testID={CHARACTER_TEST_IDS.recipeGroup}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            {group.color ? <CharacterToneDot color={tones[skillColorKey(group.color)]} /> : null}
            <Text accessibilityRole="header" style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.foreground }}>
              {recipeGroupHeading(group, otherRecipesLabel(coloured))}
            </Text>
          </View>
          <CharacterCappedList items={group.recipes} keyOf={(recipe) => recipe.id} noun="recipes" renderItem={(recipe) => <CharacterRecipeName name={recipe.name} profession={profession} />} />
        </View>
      ))}
    </View>
  );
}
