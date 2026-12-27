import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { FILTER_CHIP_SKELETON_WIDTH } from "../../constants/filters";

interface FilterChipsSkeletonProps {
  /** What is loading, for screen readers. */
  label: string;
  count: number;
  testID: string;
}

/** Stands in for a group of filter chips while its data loads: the same wrapping rows of touch-sized pills. */
export default function FilterChipsSkeleton({ label, count, testID }: FilterChipsSkeletonProps) {
  const { spacing } = useTheme();
  return (
    <LoadingRegion label={label}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }} testID={testID}>
        {Array.from({ length: count }, (_, index) => (
          <Skeleton height={MIN_TOUCH_TARGET} key={index} width={FILTER_CHIP_SKELETON_WIDTH} />
        ))}
      </View>
    </LoadingRegion>
  );
}
