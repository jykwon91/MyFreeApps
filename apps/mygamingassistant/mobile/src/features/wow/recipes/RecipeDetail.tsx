import { RECIPE_PROFESSION_LABELS, RECIPES_TEXT } from "@mygamingassistant/api-client/wow/data/recipes/recipesConfig";
import { professionGuideHref } from "@mygamingassistant/api-client/wow/lib/recipes/learnSummary";
import type { RecipeEntry } from "@mygamingassistant/api-client/wow/types/recipes/recipeEntry";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import ItemNameLink from "../items/ItemNameLink";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";
import RecipeCraftCost from "./RecipeCraftCost";
import RecipeLearnDetail from "./RecipeLearnDetail";
import RecipeSkillColors from "./RecipeSkillColors";

interface RecipeDetailProps {
  entry: RecipeEntry;
  faction: PlayerFaction;
  zoneId: number | null;
  level: number | null;
}

/** An open recipe: what it makes (its details open from the name), what a craft costs, the skill colours, where to learn it and the profession's guide. */
export default function RecipeDetail({ entry, faction, zoneId, level }: RecipeDetailProps) {
  const { colors, spacing, fontSize } = useTheme();
  const label = RECIPE_PROFESSION_LABELS[entry.profession];
  const count = entry.makes && entry.makes.count > 1 ? ` ×${entry.makes.count}` : "";
  return (
    <View style={{ gap: spacing.md }}>
      {entry.makes ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
          <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{RECIPES_TEXT.makesLabel}</Text>
          <ItemNameLink itemId={entry.makes.id} name={entry.makes.name} detail={count.trim()} />
          {count ? <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{count}</Text> : null}
        </View>
      ) : null}
      {entry.reagents.length > 0 ? <RecipeCraftCost entry={entry} /> : null}
      <RecipeSkillColors entry={entry} />
      <RecipeLearnDetail entry={entry} faction={faction} level={level} zoneId={zoneId} />
      <WowLink href={professionGuideHref(entry.profession)}>
        {(open) => <TextLink label={`${label} ${RECIPES_TEXT.levelingGuide}`} onPress={open} />}
      </WowLink>
    </View>
  );
}
