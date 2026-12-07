import { Skeleton, useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import type { DimensionValue } from "react-native";
import { useWindowDimensions, View } from "react-native";
import { PROFESSION_TEST_IDS } from "../../../constants/wowProfessionTiers";
import { scaledTextHeight } from "../../../utils/scaledTextHeight";

interface PriceSlotProps {
  /** True while the prices are on their way: a bar the size of the text stands in, so the card doesn't jump when they arrive. */
  isLoading: boolean;
  /** The font size of the text the price will be. */
  fontSize: number;
  /** How wide that text usually runs. */
  width: DimensionValue;
  children: ReactNode;
}

/** Where a price goes on a card whose other text is already there: its text, or a loading bar in its place. */
export default function PriceSlot({ isLoading, fontSize, width, children }: PriceSlotProps) {
  const { fontScale } = useWindowDimensions();
  const { spacing } = useTheme();
  if (!isLoading) return <>{children}</>;
  return (
    <View style={{ paddingVertical: spacing.xs / 2 }} testID={PROFESSION_TEST_IDS.priceSlot}>
      <Skeleton height={scaledTextHeight(fontSize, fontScale)} width={width} />
    </View>
  );
}
