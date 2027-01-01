import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import type { PriceText } from "../../../types/PriceText";
import PriceSlot from "../professionTiers/PriceSlot";

interface PriceRowProps {
  label: string;
  price: PriceText;
  /** True while the prices come: a loading bar stands where the price will be. */
  isLoading?: boolean;
  /** A line under the row (what the sum leaves out). */
  note?: string | null;
  testID?: string;
}

/** A label on the left and its price on the right ("Ingredients for one cook ... ~24c"), read as one element. */
export default function PriceRow({ label, price, isLoading = false, note = null, testID }: PriceRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View accessible accessibilityLabel={`${label}, ${price.spoken}${note ? `. ${note}` : ""}`} style={{ gap: spacing.xs }} testID={testID}>
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: spacing.md }}>
        <Text style={{ flex: 1, fontSize: fontSize.md, color: colors.foreground }}>{label}</Text>
        <PriceSlot fontSize={fontSize.md} isLoading={isLoading} width={64}>
          <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{price.text}</Text>
        </PriceSlot>
      </View>
      {note ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{note}</Text> : null}
    </View>
  );
}
