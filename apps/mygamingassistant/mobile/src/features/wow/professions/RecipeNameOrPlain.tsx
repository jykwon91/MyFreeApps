import { useRecipeLookup } from "@mygamingassistant/api-client/wow/hooks/useRecipeLookup";
import { findRecipeEntry } from "@mygamingassistant/api-client/wow/lib/recipes/recipeEntryLookup";
import type { GameIconSize } from "@mygamingassistant/api-client/wow/types/icons/gameIconSize";
import type { RecipeProfession } from "@mygamingassistant/api-client/wow/types/recipes/recipeProfession";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import GameIcon from "../shared/GameIcon";
import RecipeNameLink from "./RecipeNameLink";

interface RecipeNameOrPlainProps {
  /** Null for a profession the Recipes screen doesn't list. */
  profession: RecipeProfession | null;
  spell: number | null;
  name: string;
  /** The empty frame's size, for a recipe not (yet) found: the recipe link has its own. */
  plainIconSize: GameIconSize;
}

/** A recipe's icon and name: once the recipe book is in, the name opens the recipe; until then (and for a profession the Recipes screen doesn't list) it is plain beside an empty frame. */
export default function RecipeNameOrPlain({ profession, spell, name, plainIconSize }: RecipeNameOrPlainProps) {
  const { colors, spacing, fontSize } = useTheme();
  const lookup = useRecipeLookup();
  const entry = lookup && profession ? findRecipeEntry(lookup, profession, spell, name) : null;
  if (entry && profession) return <RecipeNameLink icon={entry.icon} linkName={entry.name} name={name} profession={profession} quality={entry.makes?.quality} />;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexShrink: 1 }}>
      <GameIcon icon={null} kind="recipe" size={plainIconSize} />
      <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground, flexShrink: 1 }}>{name}</Text>
    </View>
  );
}
