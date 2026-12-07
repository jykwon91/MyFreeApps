import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { craftingProfession, groupKnownRecipes, guideProfession, professionGuideHref } from "@mygamingassistant/api-client/wow/lib/character/characterProfessions";
import { recipeProfession } from "@mygamingassistant/api-client/wow/lib/recipes/recipeProfession";
import type { CharacterProfession } from "@mygamingassistant/api-client/wow/types/character/characterProfession";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import TextLink from "../../shared/TextLink";
import WowLink from "../../shared/WowLink";
import CharacterCraftingRecipes from "./CharacterCraftingRecipes";
import CharacterRecipeGroups from "./CharacterRecipeGroups";

/** An open profession card's recipes. Only a crafting profession has recipe colours; the rest list them plainly. */
export default function CharacterProfessionRecipes({ profession }: { profession: CharacterProfession }) {
  const { colors, spacing } = useTheme();
  const guide = guideProfession(profession.id);
  const crafting = craftingProfession(guide);
  const recipes = recipeProfession(guide);
  return (
    <View style={{ gap: spacing.md, padding: spacing.md, borderTopWidth: 1, borderColor: colors.border }}>
      {guide ? (
        <WowLink href={professionGuideHref(guide, profession.skill)}>
          {(open) => <TextLink label={CHARACTER_COPY.professionGuide(profession.name, profession.skill)} onPress={open} />}
        </WowLink>
      ) : null}
      {crafting ? (
        <CharacterCraftingRecipes profession={profession} recipes={recipes} />
      ) : (
        <CharacterRecipeGroups groups={groupKnownRecipes(profession.recipes, profession.skill, null)} profession={recipes} />
      )}
    </View>
  );
}
