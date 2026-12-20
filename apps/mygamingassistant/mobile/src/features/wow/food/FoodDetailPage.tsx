import { foodDetailSourcesParagraph } from "@mygamingassistant/api-client/wow/data/food/foodNoteCopy";
import { FACTION_NAME } from "@mygamingassistant/api-client/wow/data/factionNames";
import { FOOD_KIND_LABEL } from "@mygamingassistant/api-client/wow/food/foodText";
import { getItSummary } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { useFoodPickerSettings } from "@mygamingassistant/api-client/wow/hooks/useFoodPickerSettings";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { useWowIconFile } from "@mygamingassistant/api-client/wow/hooks/useWowIconFile";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { FoodPageData } from "@mygamingassistant/api-client/wow/types/foodPageData";
import type { FoodRecord } from "@mygamingassistant/api-client/wow/types/food";
import { Chip, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { FOOD_ICON_SIZE, FOOD_MESSAGES, FOOD_TEST_IDS } from "../../../constants/wowFood";
import AboutPageRow from "../shared/AboutPageRow";
import GameIcon from "../shared/GameIcon";
import FoodCookingCard from "./FoodCookingCard";
import FoodEffectCard from "./FoodEffectCard";
import FoodPriceCard from "./FoodPriceCard";
import FoodReagentsCard from "./FoodReagentsCard";
import FoodRecipeCard from "./FoodRecipeCard";

interface FoodDetailPageProps {
  data: FoodPageData;
  food: FoodRecord;
}

/** One food: what it does, how to learn it, buy or cook, what goes in it, where to cook it. */
export default function FoodDetailPage({ data, food }: FoodDetailPageProps) {
  const { colors, spacing, fontSize } = useTheme();
  const icons = useWowIconFile();
  // The level asked about on What should I eat? (maybe someone else's): farm for that level.
  const [{ cookingSkill, level }] = useFoodPickerSettings();
  const [{ faction, zoneId }] = usePlayerSettings();
  const sources = data.sources.recipe(food.id);
  const learnAt = food.learn.skill ?? data.trainerSkills[String(food.id)] ?? null;
  return (
    <View style={{ gap: spacing.lg }}>
      <View style={{ gap: spacing.sm }} testID={FOOD_TEST_IDS.header}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <GameIcon icon={icons.status === "ready" ? itemIcon(food.id, icons.data) : null} kind="item" size={FOOD_ICON_SIZE} />
          <Text accessibilityRole="header" style={{ flex: 1, fontSize: fontSize.xl, fontWeight: "600", color: colors.foreground }}>
            {food.name}
          </Text>
        </View>
        <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{getItSummary(food, sources, faction, zoneId)}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          <Chip label={FOOD_KIND_LABEL[food.kind]} />
          <Chip label={FOOD_MESSAGES.eatAtLevel(food.level)} />
        </View>
      </View>
      <FoodEffectCard food={food} />
      <FoodRecipeCard cookingSkill={cookingSkill} faction={faction} food={food} learnAt={learnAt} level={level} sources={sources} zoneId={zoneId} />
      <FoodPriceCard food={food} />
      <FoodReagentsCard faction={faction} level={level} reagents={food.reagents} sources={data.sources} zoneId={zoneId} />
      <FoodCookingCard focus={food.focus} />
      <AboutPageRow
        paragraphs={[[FOOD_MESSAGES.factionNote(FACTION_NAME[faction]), " ", FOOD_MESSAGES.changeFaction], foodDetailSourcesParagraph(data.sourcesName, data.build)]}
        title={FOOD_MESSAGES.aboutFood}
      />
    </View>
  );
}
