import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PRE_BIS_TEST_IDS } from "../../../constants/wowPreBis";
import type { PriceText } from "../../../types/PriceText";

interface PreBisPriceRowProps {
  label: string;
  /** What it costs; null when nothing has an auction price (never shown as 0, which would read as free). */
  price: PriceText | null;
  noPrice: string;
  /** A line under the row (what the sum leaves out). */
  note?: string | null;
}

/** "Buy one at the auction house ........ ~2g": the label, then the price, which a screen reader hears in coins. */
export default function PreBisPriceRow({ label, price, noPrice, note = null }: PreBisPriceRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const small = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View style={{ gap: spacing.xs }} testID={PRE_BIS_TEST_IDS.price}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: spacing.sm }}>
        <Text style={{ flexShrink: 1, fontSize: fontSize.md, color: colors.foreground }}>{label}</Text>
        <Text accessibilityLabel={price ? price.spoken : noPrice} style={{ fontSize: fontSize.md, fontWeight: "600", fontStyle: price ? "normal" : "italic", color: price ? colors.foreground : colors.mutedForeground }}>
          {price ? price.text : noPrice}
        </Text>
      </View>
      {note ? <Text style={small}>{note}</Text> : null}
    </View>
  );
}
