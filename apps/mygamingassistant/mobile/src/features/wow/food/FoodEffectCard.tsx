import { describeBuff, describeRestores } from "@mygamingassistant/api-client/wow/food/foodText";
import type { FoodRecord } from "@mygamingassistant/api-client/wow/types/food";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { FOOD_MESSAGES, FOOD_TEST_IDS } from "../../../constants/wowFood";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import SectionCard from "../shared/SectionCard";

/** What eating it does, then the client's own tooltip. */
export default function FoodEffectCard({ food }: { food: FoodRecord }) {
  const { colors, spacing, fontSize } = useTheme();
  const restores = describeRestores(food);
  const line = { fontSize: fontSize.md, color: colors.foreground };
  return (
    <View testID={FOOD_TEST_IDS.effect}>
      <SectionCard title={FOOD_MESSAGES.whatItDoes}>
        {restores ? <Text style={line}>{restores}</Text> : null}
        {food.buff ? <Text style={line}>{FOOD_MESSAGES.wellFed(describeBuff(food.buff), food.buff.duration)}</Text> : null}
        {food.xpBonusPct ? (
          <View style={{ gap: spacing.xs }}>
            <Text style={line}>{FOOD_MESSAGES.xpBonus(food.xpBonusPct)}</Text>
            <View style={{ flexDirection: "row" }}>
              <ProvenanceBadge provenance={PROVENANCE.unconfirmed} />
            </View>
          </View>
        ) : null}
        {food.tooltip ? <Text style={{ fontSize: fontSize.sm, fontStyle: "italic", color: colors.mutedForeground }}>“{food.tooltip}”</Text> : null}
      </SectionCard>
    </View>
  );
}
