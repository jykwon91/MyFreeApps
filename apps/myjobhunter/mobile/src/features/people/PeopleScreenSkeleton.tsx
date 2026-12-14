import { FOLLOW_UP_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";

/** The filter chips, then cards shaped like a person's: name, relationship, last change, company and status. */
export default function PeopleScreenSkeleton() {
  const { colors, spacing, radius } = useTheme();
  return (
    <LoadingRegion label={MESSAGES.loading} style={{ gap: spacing.md }} testID="people-screen-skeleton">
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {[0, 1, 2, 3, 4, 5, 6].map((chip) => (
          <Skeleton borderRadius={radius.md} height={MIN_TOUCH_TARGET} key={chip} width={104} />
        ))}
      </View>
      {[0, 1, 2].map((card) => (
        <View key={card} style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md }}>
          <Skeleton height={20} width="50%" />
          <Skeleton height={16} width="70%" />
          <Skeleton borderRadius={radius.md} height={MIN_TOUCH_TARGET} width="40%" />
          <Skeleton borderRadius={radius.md} height={MIN_TOUCH_TARGET} width="60%" />
        </View>
      ))}
    </LoadingRegion>
  );
}
