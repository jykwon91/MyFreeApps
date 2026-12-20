import { describeAmount, describeMage } from "@mygamingassistant/api-client/wow/food/restoreText";
import type { RestoreOption } from "@mygamingassistant/api-client/wow/types/restoreOption";
import type { RestoreTrack } from "@mygamingassistant/api-client/wow/types/restoreTrack";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { FOOD_TEST_IDS } from "../../../constants/wowFood";
import FoodItemName from "./FoodItemName";

/** The Mage's conjured food or drink, first in its section: free, at the highest rank you can eat. */
export default function RestoreMageRow({ option, track }: { option: RestoreOption; track: RestoreTrack }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 2, borderRadius: radius.md, borderColor: colors.primary, backgroundColor: colors.card }} testID={FOOD_TEST_IDS.restoreMage}>
      <FoodItemName itemId={option.id} name={option.name} />
      <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{describeAmount(option, track)}</Text>
      <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.primary }}>{describeMage(option)}</Text>
    </View>
  );
}
