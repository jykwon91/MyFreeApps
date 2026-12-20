import type { FoodRecord } from "@mygamingassistant/api-client/wow/types/food";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { FOOD_MESSAGES, FOOD_SAME_AS_SHOWN } from "../../../constants/wowFood";
import FoodNameLink from "./FoodNameLink";

/** "Same effect": the other foods that do exactly the same, the first few, each opening its page. */
export default function FoodSameAs({ foods }: { foods: readonly FoodRecord[] }) {
  const { colors, spacing, fontSize } = useTheme();
  if (foods.length === 0) return null;
  const shown = foods.slice(0, FOOD_SAME_AS_SHOWN);
  const more = foods.length - shown.length;
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={muted}>{FOOD_MESSAGES.sameEffect}</Text>
      {shown.map((food) => (
        <FoodNameLink food={food} key={food.id} label={food.name} />
      ))}
      {more > 0 ? <Text style={muted}>{FOOD_MESSAGES.moreFoods(more)}</Text> : null}
    </View>
  );
}
