import { FOLLOW_UP_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useLargeText, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { SKELETON_SIZE } from "../../constants/peopleSkeleton";

/** The filters (chips, or one field at a large text size), then cards shaped like a person's: name, company, details, and the status and date. */
export default function PeopleScreenSkeleton() {
  const { colors, spacing, radius } = useTheme();
  const isLargeText = useLargeText();
  return (
    <LoadingRegion label={MESSAGES.loading} style={{ gap: spacing.md }} testID="people-screen-skeleton">
      {isLargeText ? (
        <Skeleton borderRadius={radius.md} height={MIN_TOUCH_TARGET} width="100%" />
      ) : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {[0, 1, 2, 3, 4, 5, 6].map((chip) => (
            <Skeleton borderRadius={radius.md} height={MIN_TOUCH_TARGET} key={chip} width={SKELETON_SIZE.chipWidth} />
          ))}
        </View>
      )}
      {[0, 1, 2].map((card) => (
        <View key={card} style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md }}>
          <Skeleton height={SKELETON_SIZE.nameHeight} width="50%" />
          <Skeleton borderRadius={radius.md} height={MIN_TOUCH_TARGET} width="40%" />
          <Skeleton height={SKELETON_SIZE.detailsHeight} width="70%" />
          <View style={{ flexDirection: "row", gap: spacing.md }}>
            <Skeleton borderRadius={radius.md} height={MIN_TOUCH_TARGET} width="35%" />
            <Skeleton borderRadius={radius.md} height={MIN_TOUCH_TARGET} width="45%" />
          </View>
        </View>
      ))}
    </LoadingRegion>
  );
}
