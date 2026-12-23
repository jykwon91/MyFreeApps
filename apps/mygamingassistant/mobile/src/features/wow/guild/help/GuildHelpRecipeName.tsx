import { useRecipeLookup } from "@mygamingassistant/api-client/wow/hooks/useRecipeLookup";
import { guideProfession } from "@mygamingassistant/api-client/wow/lib/character/characterProfessions";
import { findRecipeEntry } from "@mygamingassistant/api-client/wow/lib/recipes/recipeEntryLookup";
import { recipeProfession } from "@mygamingassistant/api-client/wow/lib/recipes/recipeProfession";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GUILD_ICON_SIZES } from "../../../../constants/wowGuild";
import RecipeNameLink from "../../professions/RecipeNameLink";
import GameIcon from "../../shared/GameIcon";

interface GuildHelpRecipeNameProps {
  /** The profession's id; undefined for a recipe nobody in the guild is known to make. */
  professionId: number | undefined;
  spell: number;
  name: string;
}

/** A recipe's icon and name: once the recipe book is in, the name opens the recipe; until then (and for a profession the Recipes screen doesn't list) it is plain beside an empty frame. */
export default function GuildHelpRecipeName({ professionId, spell, name }: GuildHelpRecipeNameProps) {
  const { colors, spacing, fontSize } = useTheme();
  const lookup = useRecipeLookup();
  const profession = professionId === undefined ? null : recipeProfession(guideProfession(professionId));
  const entry = lookup && profession ? findRecipeEntry(lookup, profession, spell, name) : null;
  if (entry && profession) return <RecipeNameLink icon={entry.icon} linkName={entry.name} name={name} profession={profession} quality={entry.makes?.quality} />;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexShrink: 1 }}>
      <GameIcon icon={null} kind="recipe" size={GUILD_ICON_SIZES.profession} />
      <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground, flexShrink: 1 }}>{name}</Text>
    </View>
  );
}
