import { RECIPE_PROFESSION_LABELS } from "@mygamingassistant/api-client/wow/data/recipes/recipesConfig";
import { DROP_RECIPE_SOURCE_LABELS } from "@mygamingassistant/api-client/wow/data/dropRecipes/dropRecipesConfig";
import { dropRecipeSummary } from "@mygamingassistant/api-client/wow/lib/dropRecipes/dropRecipeSummary";
import type { DropRecipe } from "@mygamingassistant/api-client/wow/types/dropRecipes/dropRecipe";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { CollapsibleHeader, useTheme } from "@platform/mobile";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import { memo, useState } from "react";
import { Text, View } from "react-native";
import { DROP_RECIPE_CHEVRON_SIZE, DROP_RECIPE_ICON_SIZE, DROP_RECIPES_MESSAGES, DROP_RECIPES_TEST_IDS } from "../../../constants/wowDropRecipes";
import GameIcon from "../shared/GameIcon";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import DropRecipeItemLine from "./DropRecipeItemLine";
import DropRecipeKnownChip from "./DropRecipeKnownChip";
import DropRecipeSourceTags from "./DropRecipeSourceTags";
import DropRecipeTradeLine from "./DropRecipeTradeLine";
import DropRecipeWhere from "./DropRecipeWhere";

interface DropRecipeCardProps {
  recipe: DropRecipe;
  faction: PlayerFaction;
  icons: WowIconFile | null;
  /** The picked character already knows it: marked, still listed. */
  isKnown: boolean;
}

/**
 * Shut: the recipe, its skill, the kinds of place it drops and the best spot's odds. Open: every spot, the recipe item and whether
 * it trades. The open part is made only once it is open.
 */
function DropRecipeCard({ recipe, faction, icons, isKnown }: DropRecipeCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const Chevron = isOpen ? ChevronUp : ChevronDown;
  const skill = `${RECIPE_PROFESSION_LABELS[recipe.profession]} ${recipe.skill}`;
  const summary = dropRecipeSummary(recipe);
  const actionLabel = [
    isKnown ? DROP_RECIPES_MESSAGES.knownCard(recipe.name) : DROP_RECIPES_MESSAGES.openCard(recipe.name),
    skill,
    recipe.sources.map((source) => DROP_RECIPE_SOURCE_LABELS[source]).join(", "),
    summary,
  ].join(". ");
  return (
    <View style={{ borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={DROP_RECIPES_TEST_IDS.card}>
      <CollapsibleHeader
        action={<Chevron color={colors.mutedForeground} size={DROP_RECIPE_CHEVRON_SIZE} />}
        actionLabel={actionLabel}
        aside={isKnown ? <DropRecipeKnownChip /> : undefined}
        below={
          <View style={{ gap: spacing.xs }}>
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{skill}</Text>
            <DropRecipeSourceTags sources={recipe.sources} />
            <Text style={{ fontSize: fontSize.md, color: colors.foreground }} testID={DROP_RECIPES_TEST_IDS.summary}>
              {summary}
            </Text>
          </View>
        }
        isOpen={isOpen}
        leading={<GameIcon icon={recipe.icon} kind="recipe" size={DROP_RECIPE_ICON_SIZE} />}
        onToggle={() => setIsOpen(!isOpen)}
        style={{ padding: spacing.md }}
        title={recipe.name}
        titleSize="lg"
      />
      {isOpen ? (
        <View style={{ gap: spacing.md, padding: spacing.md, borderTopWidth: 1, borderColor: colors.border }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
              {DROP_RECIPES_MESSAGES.where}
            </Text>
            <ProvenanceBadge provenance={PROVENANCE.classic} />
          </View>
          <DropRecipeWhere faction={faction} recipe={recipe} />
          <View style={{ gap: spacing.xs, paddingTop: spacing.md, borderTopWidth: 1, borderColor: colors.border }}>
            <DropRecipeItemLine icons={icons} item={recipe.item} />
            <DropRecipeTradeLine faction={faction} recipe={recipe} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

export default memo(DropRecipeCard);
