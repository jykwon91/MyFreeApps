import { useMemo } from "react";
import UseCharacterReset from "@/games/wow-forever/components/character/UseCharacterReset";
import FoodDataNote from "@/games/wow-forever/components/food/FoodDataNote";
import EmptyStateNote from "@/games/wow-forever/components/shared/EmptyStateNote";
import FoodNextUpgrade from "@/games/wow-forever/components/food/FoodNextUpgrade";
import FoodPickerInputs from "@/games/wow-forever/components/food/FoodPickerInputs";
import SettledStatus from "@/games/wow-forever/components/shared/SettledStatus";
import PriceStatus from "@/games/wow-forever/components/prices/PriceStatus";
import FoodRunnersUp from "@/games/wow-forever/components/food/FoodRunnersUp";
import RestoreSections from "@/games/wow-forever/components/food/RestoreSections";
import FoodTopPick from "@/games/wow-forever/components/food/FoodTopPick";
import FoodTrainTarget from "@/games/wow-forever/components/food/FoodTrainTarget";
import WowPageHeader from "@/games/wow-forever/components/shared/WowPageHeader";
import { findClass, findSpec } from "@mygamingassistant/api-client/wow/data/classes";
import { FOODS, TRAINER_SKILLS } from "@mygamingassistant/api-client/wow/data/food/foodData";
import { ACTIVITY_PHRASE } from "@mygamingassistant/api-client/wow/food/foodActivities";
import { levelCap } from "@mygamingassistant/api-client/wow/data/levelCap";
import { rankFoods } from "@mygamingassistant/api-client/wow/food/rankFoods";
import { useFoodPickerSettings, type FoodPickerSettings } from "@mygamingassistant/api-client/wow/hooks/useFoodPickerSettings";

/** "a level 35 Fury Warrior" / "a level 35 Warrior". */
function describeWho(settings: FoodPickerSettings, level: number): string {
  const cls = findClass(settings.classId)?.name ?? "";
  const spec = findSpec(settings.classId, settings.specId)?.name;
  return spec ? `a level ${level} ${spec} ${cls}` : `a level ${level} ${cls}`;
}

/** /wow-forever/food — the best food to cook for your level, class and what you're doing. */
export default function WowFoodPickerPage() {
  const [settings, update, characterDefault] = useFoodPickerSettings();
  const { level, activity, cookingSkill } = settings;
  const result = useMemo(
    () => (level === null ? null : rankFoods(FOODS, { ...settings, level, levelCap: levelCap() }, TRAINER_SKILLS)),
    [settings, level],
  );
  const who = level === null ? "" : describeWho(settings, level);

  let status = "Enter a level to see the best food.";
  if (result?.top) status = `Best pick: ${result.top.food.name}.`;
  else if (result) status = "Nothing fits yet.";

  return (
    <div className="p-4 sm:p-8 space-y-6 max-w-4xl">
      <WowPageHeader
        title="What should I eat?"
        subtitle="What to eat and drink at your level — a Mage's free ones first — and the best food to cook."
        backTo="/wow-forever"
        backLabel="Back to WoW Forever"
      />
      <FoodPickerInputs settings={settings} onChange={update} />
      <UseCharacterReset state={characterDefault} />
      <SettledStatus message={status} />

      {result === null || level === null ? (
        <EmptyStateNote message="Enter a level to see what to cook." />
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Best food for {who} {ACTIVITY_PHRASE[activity]}
            {cookingSkill === null ? "" : ` with Cooking ${cookingSkill}`}.
          </p>
          <PriceStatus withoutPrices="showing the food without prices" />
          <RestoreSections level={level} classId={settings.classId} />
          <section data-testid="cooked-food" className="space-y-4">
          <h2 className="text-base font-semibold pt-2">Cooked food for your activity</h2>
          {result.top ? (
            <FoodTopPick pick={result.top} activity={activity} who={who} />
          ) : (
            <EmptyStateNote message="Nothing you can eat at this level helps with that yet." />
          )}
          {result.trainFor && cookingSkill !== null ? (
            <FoodTrainTarget pick={result.trainFor} cookingSkill={cookingSkill} activity={activity} />
          ) : null}
          {result.nextUpgrade ? <FoodNextUpgrade level={result.nextUpgrade.level} pick={result.nextUpgrade.pick} /> : null}
          <FoodRunnersUp key={`${activity}/${level}`} picks={result.runnersUp} activity={activity} />
          </section>
          <FoodDataNote weightsLabel={result.weights.label} />
        </div>
      )}
    </div>
  );
}
