import { Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { SKELETON_SIZE } from "../../constants/peopleSkeleton";
import LinkedInSearchRowsSkeleton from "./LinkedInSearchRowsSkeleton";

/** The "Find on LinkedIn" section's place in a whole-screen skeleton: heading, hint, then the rows. */
export default function FindOnLinkedInScreenSkeleton() {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.md }} testID="skeleton-find-on-linkedin">
      <View style={{ gap: spacing.xs }}>
        <Skeleton height={22} width="40%" />
        <Skeleton height={SKELETON_SIZE.detailsHeight} width="90%" />
      </View>
      <LinkedInSearchRowsSkeleton />
    </View>
  );
}
