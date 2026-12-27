import { Skeleton, useScaledTextHeight, useTheme } from "@platform/mobile";
import type { DimensionValue } from "react-native";
import { View } from "react-native";

/**
 * Stands in for a `TransactionFact`: a label line over a value line, each as tall as its text at the phone's text size,
 * so the block grows with large text instead of staying one fixed height.
 */
export default function FactSkeleton({ width = "100%" }: { width?: DimensionValue }) {
  const { spacing, fontSize } = useTheme();
  const label = useScaledTextHeight(fontSize.sm);
  const value = useScaledTextHeight(fontSize.md);
  return (
    <View style={{ gap: spacing.xs }}>
      <Skeleton height={label} testID="fact-skeleton-label" width="40%" />
      <Skeleton height={value} testID="fact-skeleton-value" width={width} />
    </View>
  );
}
