import { View } from "react-native";
import { useTheme } from "../theme/useTheme";
import type { FactSkeletonProps } from "../types/FactSkeletonProps";
import TextLineSkeleton from "./TextLineSkeleton";

/** Stands in for a label line over a value line, each as tall as the text it will be. */
export default function FactSkeleton({ label, width = "100%" }: FactSkeletonProps) {
  const { spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <TextLineSkeleton fontSize={fontSize.sm} testID="fact-skeleton-label" text={label} width="40%" />
      <TextLineSkeleton fontSize={fontSize.md} testID="fact-skeleton-value" width={width} />
    </View>
  );
}
