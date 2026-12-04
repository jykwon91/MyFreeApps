import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { CLASS_CHANGES_SKELETON_ROWS, CLASS_MESSAGES } from "../../../constants/wowClasses";

/** Stands in for the two groups of changes: a count, some rows and the "Show all" button each. */
export default function ClassChangesSkeleton() {
  const { spacing, fontSize } = useTheme();
  return (
    <LoadingRegion label={CLASS_MESSAGES.loadingChanges} style={{ gap: spacing.lg }}>
      {[0, 1].map((group) => (
        <View key={group} style={{ gap: spacing.sm }}>
          <Skeleton height={fontSize.md} width="45%" />
          {Array.from({ length: CLASS_CHANGES_SKELETON_ROWS }, (_, row) => (
            <Skeleton height={fontSize.md} key={row} width="85%" />
          ))}
          <Skeleton height={MIN_TOUCH_TARGET} />
        </View>
      ))}
    </LoadingRegion>
  );
}
