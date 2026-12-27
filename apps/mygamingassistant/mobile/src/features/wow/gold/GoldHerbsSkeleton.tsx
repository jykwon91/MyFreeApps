import { GOLD_COPY } from "@mygamingassistant/api-client/wow/data/gold/goldPageCopy";
import { HERBS_SHOWN } from "@mygamingassistant/api-client/wow/data/professions/gathering/gatheringConfig";
import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { GOLD_TEST_IDS } from "../../../constants/wowGold";
import DirectionsLinkSkeleton from "../shared/DirectionsLinkSkeleton";

/** Stands in for the herb ranking: the same cards as `GoldHerbRow`, one per herb shown (a name and price, the spot, its Directions link, then where else). */
export default function GoldHerbsSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <LoadingRegion label={GOLD_COPY.herbs.loading} style={{ gap: spacing.md }} testID={GOLD_TEST_IDS.herbsSkeleton}>
      {Array.from({ length: HERBS_SHOWN }, (_, row) => (
        <View key={row} style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}>
          <Skeleton height={MIN_TOUCH_TARGET} width="60%" />
          <Skeleton height={fontSize.lg} width="30%" />
          <Skeleton height={fontSize.sm} width="90%" />
          <DirectionsLinkSkeleton testID={GOLD_TEST_IDS.directionsSkeleton} />
        </View>
      ))}
    </LoadingRegion>
  );
}
