import { itemSkillText, learnText } from "@mygamingassistant/api-client/wow/crafting/learnText";
import { RECIPE_PROFESSION_LABELS, RECIPES_TEXT } from "@mygamingassistant/api-client/wow/data/recipes/recipesConfig";
import { hasSources } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import { recipeSpell } from "@mygamingassistant/api-client/wow/lib/recipes/recipeSpell";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import type { RecipeEntry } from "@mygamingassistant/api-client/wow/types/recipes/recipeEntry";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { RECIPE_REAGENT_ICON_SIZE } from "../../../constants/wowRecipes";
import ItemNameLink from "../items/ItemNameLink";
import GameIcon from "../shared/GameIcon";
import RecipeSources from "./RecipeSources";
import RecipeTrainers from "./RecipeTrainers";

interface RecipeLearnDetailProps {
  entry: RecipeEntry;
  faction: PlayerFaction;
  zoneId: number | null;
  level: number | null;
  icons: WowIconFile | null;
}

/** Where to learn it: the trainers, or the recipe item and every place it is sold, taught or dropped. */
export default function RecipeLearnDetail({ entry, faction, zoneId, level, icons }: RecipeLearnDetailProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { learn, recipeSources, profession } = entry;
  const label = RECIPE_PROFESSION_LABELS[profession];
  const text = { fontSize: fontSize.md, color: colors.foreground };
  if (learn.kind === "trainer" && !learn.newInForever && profession !== "cooking") {
    return (
      <View style={{ gap: spacing.xs }}>
        <Text style={text}>{learnText(learn, label)}:</Text>
        <RecipeTrainers faction={faction} profession={profession} professionLabel={label} skill={learn.skill} spell={recipeSpell(entry)} zoneId={zoneId} />
      </View>
    );
  }
  if (learn.kind !== "item") return <Text style={text}>{learnText(learn, label)}</Text>;
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
        <Text style={text}>{RECIPES_TEXT.learnFrom}</Text>
        <GameIcon icon={icons ? itemIcon(learn.itemId, icons) : null} kind="item" size={RECIPE_REAGENT_ICON_SIZE} />
        <ItemNameLink itemId={learn.itemId} name={learn.item} />
        <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>({itemSkillText(learn)})</Text>
      </View>
      {recipeSources && hasSources(recipeSources) ? (
        <RecipeSources faction={faction} level={level} sources={recipeSources} zoneId={zoneId} />
      ) : (
        <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{RECIPES_TEXT.noSource}</Text>
      )}
    </View>
  );
}
