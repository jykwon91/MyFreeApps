import { describeRestores, learnLabel, pickKindLabel } from "@mygamingassistant/api-client/wow/food/foodText";
import type { FoodPick } from "@mygamingassistant/api-client/wow/food/rankFoods";
import { Chip, useTheme } from "@platform/mobile";
import { View } from "react-native";

/** How to learn it, whether it is a drink or a feast, and what it heals or restores. */
export default function FoodChips({ pick }: { pick: FoodPick }) {
  const { spacing } = useTheme();
  const restores = describeRestores(pick.food);
  const kind = pickKindLabel(pick.food.kind);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
      <Chip label={learnLabel(pick)} />
      {kind ? <Chip label={kind} /> : null}
      {restores ? <Chip label={restores} /> : null}
    </View>
  );
}
