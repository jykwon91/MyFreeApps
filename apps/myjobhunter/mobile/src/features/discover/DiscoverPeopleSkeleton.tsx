import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { PHONE_DISCOVER_PEOPLE_MESSAGES as PHONE } from "../../constants/discoverPeople";
import FindOnLinkedInScreenSkeleton from "../linkedin/FindOnLinkedInScreenSkeleton";

/** The people screen's shape while the company loads: the people section, then Find on LinkedIn. */
export default function DiscoverPeopleSkeleton() {
  const { spacing, radius } = useTheme();
  return (
    <LoadingRegion label={PHONE.loading} style={{ gap: spacing.xl, padding: spacing.lg }} testID="discover-people-skeleton">
      <View style={{ gap: spacing.md }}>
        <Skeleton height={22} width="25%" />
        <Skeleton borderRadius={radius.md} height={MIN_TOUCH_TARGET} />
        <Skeleton borderRadius={radius.md} height={88} />
      </View>
      <FindOnLinkedInScreenSkeleton />
    </LoadingRegion>
  );
}
