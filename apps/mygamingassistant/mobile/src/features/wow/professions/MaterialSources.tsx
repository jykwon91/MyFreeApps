import { matSourcePlan } from "@mygamingassistant/api-client/wow/crafting/matSourcePlan";
import { describeDisenchant, unknownMat } from "@mygamingassistant/api-client/wow/crafting/matSources";
import { makerOf } from "@mygamingassistant/api-client/wow/crafting/shoppingList";
import { MAT_SOURCE_TEXT } from "@mygamingassistant/api-client/wow/data/professions/crafting/matSourceText";
import type { CraftPlace } from "@mygamingassistant/api-client/wow/types/craftPlace";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PROFESSIONS_TEST_IDS } from "../../../constants/wowProfessions";
import { makeItSentence } from "../../../utils/makeItSentence";
import FarmSkinningList from "../farm/FarmSkinningList";
import FoodSourceList from "../food/FoodSourceList";

interface MaterialSourcesProps {
  itemId: number;
  place: CraftPlace;
  professionLabel: string;
}

/** Everything known about where a material comes from: make it, disenchant, skin, buy, quest, farm. */
export default function MaterialSources({ itemId, place, professionLabel }: MaterialSourcesProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { sources, madeBy, makeOnly, alsoMake, askMaker, known } = matSourcePlan(itemId, place, professionLabel);
  const maker = makerOf(itemId, place.file.recipes);
  const body = { fontSize: fontSize.sm, color: colors.foreground };
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  if (makeOnly) {
    return (
      <Text style={body} testID={PROFESSIONS_TEST_IDS.materialSources}>
        {`${makeItSentence(maker, MAT_SOURCE_TEXT.youMake)} ${MAT_SOURCE_TEXT.materialsOnList}`}
      </Text>
    );
  }
  return (
    <View style={{ gap: spacing.md }} testID={PROFESSIONS_TEST_IDS.materialSources}>
      {sources.disenchant ? (
        <Text style={body}>
          {`${describeDisenchant(sources.disenchant)} `}
          <Text style={muted}>{MAT_SOURCE_TEXT.disenchantHow}</Text>
        </Text>
      ) : null}
      {sources.skinning ? <FarmSkinningList faction={place.faction} level={place.level} skinning={sources.skinning} zoneId={place.zoneId} /> : null}
      {alsoMake ? <Text style={muted}>{makeItSentence(maker, MAT_SOURCE_TEXT.alsoMake)}</Text> : null}
      {askMaker && madeBy ? <Text style={body}>{MAT_SOURCE_TEXT.askMaker(madeBy)}</Text> : null}
      <FoodSourceList faction={place.faction} level={place.level} preferEasySources sources={sources} zoneId={place.zoneId} />
      {known ? null : <Text style={muted}>{unknownMat(itemId)}</Text>}
    </View>
  );
}
