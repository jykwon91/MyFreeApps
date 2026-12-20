import { useDebouncedValue } from "@platform/core/hooks/useDebouncedValue";
import { levelCap } from "@mygamingassistant/api-client/wow/data/levelCap";
import { foodPickerNoteParagraphs } from "@mygamingassistant/api-client/wow/data/food/foodNoteCopy";
import { ACTIVITY_PHRASE } from "@mygamingassistant/api-client/wow/food/foodActivities";
import { describeWho } from "@mygamingassistant/api-client/wow/food/foodText";
import { rankFoods } from "@mygamingassistant/api-client/wow/food/rankFoods";
import { useFoodPickerSettings } from "@mygamingassistant/api-client/wow/hooks/useFoodPickerSettings";
import type { FoodPageData } from "@mygamingassistant/api-client/wow/types/foodPageData";
import { useAnnouncement, useTheme } from "@platform/mobile";
import { useMemo } from "react";
import { Text, View } from "react-native";
import { FOOD_ANNOUNCE_DELAY_MS, FOOD_MESSAGES, FOOD_TEST_IDS } from "../../../constants/wowFood";
import PriceStatusLine from "../prices/PriceStatusLine";
import AboutPageRow from "../shared/AboutPageRow";
import FoodNextUpgrade from "./FoodNextUpgrade";
import FoodPickerInputs from "./FoodPickerInputs";
import FoodRunnersUp from "./FoodRunnersUp";
import FoodTopPick from "./FoodTopPick";
import FoodTrainTarget from "./FoodTrainTarget";
import RestoreSections from "./RestoreSections";

/** The loaded picker: the question, what to eat and drink now, then the best food to cook for it. */
export default function FoodPicker({ data }: { data: FoodPageData }) {
  const { colors, spacing, fontSize } = useTheme();
  const [settings, update, characterDefault] = useFoodPickerSettings();
  const { level, activity, cookingSkill } = settings;
  const result = useMemo(
    () => (level === null ? null : rankFoods(data.foods, { ...settings, level, levelCap: levelCap() }, data.trainerSkills)),
    [data, settings, level],
  );
  const who = level === null ? "" : describeWho(settings, level);
  let status: string = FOOD_MESSAGES.noLevelStatus;
  if (result?.top) status = FOOD_MESSAGES.bestPick(result.top.food.name);
  else if (result) status = FOOD_MESSAGES.nothingFits;
  // Read out once the typing stops, not at every digit.
  useAnnouncement(useDebouncedValue(status, FOOD_ANNOUNCE_DELAY_MS), "polite", { onChangeOnly: true });

  return (
    <>
      <FoodPickerInputs characterDefault={characterDefault} onChange={update} settings={settings} />
      {result === null || level === null ? (
        <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }} testID={FOOD_TEST_IDS.empty}>
          {FOOD_MESSAGES.enterLevel}
        </Text>
      ) : (
        <>
          <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }} testID={FOOD_TEST_IDS.summary}>
            {FOOD_MESSAGES.echo(who, ACTIVITY_PHRASE[activity], cookingSkill)}
          </Text>
          <PriceStatusLine withoutPrices={FOOD_MESSAGES.withoutPrices} />
          <RestoreSections classId={settings.classId} data={data} level={level} />
          <View style={{ gap: spacing.md }} testID={FOOD_TEST_IDS.cooked}>
            <Text accessibilityRole="header" style={{ fontSize: fontSize.xl, fontWeight: "600", color: colors.foreground }}>
              {FOOD_MESSAGES.cookedHeading}
            </Text>
            {result.top ? (
              <FoodTopPick activity={activity} pick={result.top} who={who} />
            ) : (
              <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{FOOD_MESSAGES.nothingHelps}</Text>
            )}
            {result.trainFor && cookingSkill !== null ? <FoodTrainTarget activity={activity} cookingSkill={cookingSkill} pick={result.trainFor} /> : null}
            {result.nextUpgrade ? <FoodNextUpgrade level={result.nextUpgrade.level} pick={result.nextUpgrade.pick} /> : null}
            <FoodRunnersUp activity={activity} key={`${activity}/${level}`} picks={result.runnersUp} />
          </View>
          <AboutPageRow paragraphs={foodPickerNoteParagraphs(result.weights.label, data.build)} title={FOOD_MESSAGES.aboutPicker} />
        </>
      )}
    </>
  );
}
