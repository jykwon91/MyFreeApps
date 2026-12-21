import { PLACES_SKELETON_CARDS } from "@mygamingassistant/api-client/wow/data/builds/buildsConfig";
import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { BUILDS_MESSAGES, BUILDS_TEST_IDS } from "../../../constants/wowBuilds";

/** "Where to go" while the item pages load. */
export default function PlacesSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <LoadingRegion label={BUILDS_MESSAGES.loadingPlaces} style={{ gap: spacing.lg }} testID={BUILDS_TEST_IDS.placesSkeleton}>
      {Array.from({ length: PLACES_SKELETON_CARDS }, (_, card) => (
        <View key={card} style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}>
          <Skeleton height={fontSize.lg} width="45%" />
          <Skeleton height={MIN_TOUCH_TARGET} width="75%" />
          <Skeleton height={fontSize.sm} width="50%" />
        </View>
      ))}
    </LoadingRegion>
  );
}
