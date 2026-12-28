import { TextLineSkeleton, useTheme } from "@platform/mobile";
import type { DimensionValue } from "react-native";
import { View } from "react-native";

/** Stands in for a `TransactionFact`: a label line over a value line, each as tall as the text it will be. */
export default function FactSkeleton({ width = "100%" }: { width?: DimensionValue }) {
  const { spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <TextLineSkeleton fontSize={fontSize.sm} testID="fact-skeleton-label" width="40%" />
      <TextLineSkeleton fontSize={fontSize.md} testID="fact-skeleton-value" width={width} />
    </View>
  );
}
