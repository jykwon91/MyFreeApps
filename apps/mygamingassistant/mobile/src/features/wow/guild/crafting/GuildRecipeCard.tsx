import { RECIPE_CRAFTERS_COLLAPSE_LABEL, RECIPE_CRAFTERS_VISIBLE, RECIPE_SEARCH_COPY } from "@mygamingassistant/api-client/wow/data/guild/recipeSearchConfig";
import type { GuildRecipe } from "@mygamingassistant/api-client/wow/types/guild/guildRecipe";
import type { RecipeEntry } from "@mygamingassistant/api-client/wow/types/recipes/recipeEntry";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text, View } from "react-native";
import { GUILD_ICON_SIZES, GUILD_STALE_OPACITY, GUILD_TEST_IDS } from "../../../../constants/wowGuild";
import GameIcon from "../../shared/GameIcon";
import RecipeNameLink from "../../professions/RecipeNameLink";
import GuildCrafterRow from "./GuildCrafterRow";
import GuildRecipeProfession from "./GuildRecipeProfession";

interface GuildRecipeCardProps {
  recipe: GuildRecipe;
  /** Our data for the recipe (icon, the item it makes); null while it loads or when we don't have it. */
  entry: RecipeEntry | null;
  /** Every crafter is listed, not just the best. */
  isOpen: boolean;
  onToggle: () => void;
  /** A newer search is on its way: this answer is the last one. */
  isStale: boolean;
}

/** One matching recipe: its icon and name (opening the recipe) and profession (opening its guide), then the member who knows it best; the rest of the guild who know it are one tap away. */
export default function GuildRecipeCard({ recipe, entry, isOpen, onToggle, isStale }: GuildRecipeCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const hidden = recipe.crafters.length - RECIPE_CRAFTERS_VISIBLE;
  const shown = isOpen ? recipe.crafters : recipe.crafters.slice(0, RECIPE_CRAFTERS_VISIBLE);
  const icon = entry?.icon ?? null;
  return (
    <View style={{ gap: spacing.xs, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card, opacity: isStale ? GUILD_STALE_OPACITY : 1 }} testID={GUILD_TEST_IDS.recipe}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm }}>
        {entry ? (
          <RecipeNameLink icon={icon} linkName={entry.name} name={recipe.name} profession={entry.profession} quality={entry.makes?.quality} />
        ) : (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexShrink: 1 }}>
            <GameIcon icon={icon} kind="recipe" size={GUILD_ICON_SIZES.profession} />
            <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground, flexShrink: 1 }}>{recipe.name}</Text>
          </View>
        )}
        <GuildRecipeProfession professionId={recipe.profession_id} />
      </View>
      <View accessibilityLabel={RECIPE_SEARCH_COPY.knowsLabel(recipe.name)} accessibilityRole="list">
        {shown.map((crafter) => (
          <GuildCrafterRow crafter={crafter} key={crafter.slug} />
        ))}
      </View>
      {hidden > 0 ? (
        <Pressable
          accessibilityLabel={isOpen ? RECIPE_CRAFTERS_COLLAPSE_LABEL : RECIPE_SEARCH_COPY.showMore(hidden)}
          accessibilityRole="button"
          accessibilityState={{ expanded: isOpen }}
          onPress={onToggle}
          style={{ minHeight: MIN_TOUCH_TARGET, alignSelf: "flex-start", justifyContent: "center" }}
        >
          <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.primary }}>{isOpen ? RECIPE_CRAFTERS_COLLAPSE_LABEL : RECIPE_SEARCH_COPY.showMore(hidden)}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
