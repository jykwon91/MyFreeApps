import { RECIPE_PROFESSION_LABELS, RECIPES_TEXT } from "@mygamingassistant/api-client/wow/data/recipes/recipesConfig";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import { professionGuideHref } from "@mygamingassistant/api-client/wow/lib/recipes/learnSummary";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import type { RecipeEntry } from "@mygamingassistant/api-client/wow/types/recipes/recipeEntry";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { RECIPE_REAGENT_ICON_SIZE } from "../../../constants/wowRecipes";
import ItemNameLink from "../items/ItemNameLink";
import GameIcon from "../shared/GameIcon";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";
import RecipeCraftCost from "./RecipeCraftCost";
import RecipeFarmLink from "./RecipeFarmLink";
import RecipeLearnDetail from "./RecipeLearnDetail";
import RecipeSkillColors from "./RecipeSkillColors";

interface RecipeDetailProps {
  entry: RecipeEntry;
  faction: PlayerFaction;
  zoneId: number | null;
  level: number | null;
  icons: WowIconFile | null;
}

/** An open recipe: what it makes (its details open from the name), what a craft costs, a link to farm its materials, the skill colours, where to learn it and the profession's guide. */
export default function RecipeDetail({ entry, faction, zoneId, level, icons }: RecipeDetailProps) {
  const { colors, spacing, fontSize } = useTheme();
  const label = RECIPE_PROFESSION_LABELS[entry.profession];
  const count = entry.makes && entry.makes.count > 1 ? ` ×${entry.makes.count}` : "";
  return (
    <View style={{ gap: spacing.md }}>
      {entry.makes ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
          <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{RECIPES_TEXT.makesLabel}</Text>
          <GameIcon icon={icons ? itemIcon(entry.makes.id, icons) : null} kind="item" size={RECIPE_REAGENT_ICON_SIZE} />
          <ItemNameLink itemId={entry.makes.id} name={entry.makes.name} detail={count.trim()} />
          {count ? <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{count}</Text> : null}
        </View>
      ) : null}
      {entry.reagents.length > 0 ? <RecipeCraftCost entry={entry} /> : null}
      {entry.reagents.length > 0 ? <RecipeFarmLink entry={entry} /> : null}
      <RecipeSkillColors entry={entry} />
      <RecipeLearnDetail entry={entry} faction={faction} icons={icons} level={level} zoneId={zoneId} />
      <WowLink href={professionGuideHref(entry.profession)}>
        {(open) => <TextLink label={`${label} ${RECIPES_TEXT.levelingGuide}`} onPress={open} />}
      </WowLink>
    </View>
  );
}
