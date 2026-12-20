import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import type { PriceText } from "../../../types/PriceText";
import PriceSlot from "../professionTiers/PriceSlot";

interface FoodPriceRowProps {
  label: string;
  price: PriceText;
  /** True while the prices come: a loading bar stands where the price will be. */
  isLoading: boolean;
}

/** A label on the left and its price on the right ("Ingredients for one cook ... ~24c"). */
export default function FoodPriceRow({ label, price, isLoading }: FoodPriceRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View accessible accessibilityLabel={`${label}, ${price.spoken}`} style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: spacing.md }}>
      <Text style={{ flex: 1, fontSize: fontSize.md, color: colors.foreground }}>{label}</Text>
      <PriceSlot fontSize={fontSize.md} isLoading={isLoading} width={64}>
        <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{price.text}</Text>
      </PriceSlot>
    </View>
  );
}
