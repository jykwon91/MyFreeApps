import { craftingProfession, groupKnownRecipes, guideProfession } from "@mygamingassistant/api-client/wow/lib/character/characterProfessions";
import type { CharacterProfession } from "@mygamingassistant/api-client/wow/types/character/characterProfession";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import CharacterCraftingRecipes from "./CharacterCraftingRecipes";
import CharacterRecipeGroups from "./CharacterRecipeGroups";

/** An open profession card's recipes. Only a crafting profession has a recipe file to colour them by; the rest list them plainly. */
export default function CharacterProfessionRecipes({ profession }: { profession: CharacterProfession }) {
  const { colors, spacing } = useTheme();
  const crafting = craftingProfession(guideProfession(profession.id));
  return (
    <View style={{ gap: spacing.md, padding: spacing.md, borderTopWidth: 1, borderColor: colors.border }}>
      {crafting ? (
        <CharacterCraftingRecipes crafting={crafting} profession={profession} />
      ) : (
        <CharacterRecipeGroups groups={groupKnownRecipes(profession.recipes, profession.skill, null)} />
      )}
    </View>
  );
}
