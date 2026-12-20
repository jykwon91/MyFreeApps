import { cookingSpotText } from "@mygamingassistant/api-client/wow/food/foodText";
import type { FoodFocus } from "@mygamingassistant/api-client/wow/types/food";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { FOOD_MESSAGES, FOOD_TEST_IDS } from "../../../constants/wowFood";
import SectionCard from "../shared/SectionCard";

/** The Forever client says what each recipe must be cooked at. */
export default function FoodCookingCard({ focus }: { focus: FoodFocus | null }) {
  const { colors, fontSize } = useTheme();
  return (
    <View testID={FOOD_TEST_IDS.cookAt}>
      <SectionCard title={FOOD_MESSAGES.whereToCook}>
        <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{cookingSpotText(focus)}</Text>
      </SectionCard>
    </View>
  );
}
