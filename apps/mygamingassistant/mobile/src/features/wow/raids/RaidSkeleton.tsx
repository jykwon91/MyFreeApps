import { RAID_SKELETON } from "@mygamingassistant/api-client/wow/data/raidPage";
import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { RAID_BANNER_ASPECT_RATIO, RAID_LOADING_LABEL, RAID_TEST_IDS } from "../../../constants/wowRaid";

const CARDS = Array.from({ length: RAID_SKELETON.CARDS }, (_, index) => index);
const ROWS = Array.from({ length: RAID_SKELETON.ROWS }, (_, index) => index);

/** The screen's shape while the raid loads: the header card, then cards of rows, so nothing jumps when it lands. */
export default function RaidSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const box = { overflow: "hidden", borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card } as const;
  return (
    <LoadingRegion label={RAID_LOADING_LABEL} style={{ gap: spacing.lg }} testID={RAID_TEST_IDS.skeleton}>
      <View style={box}>
        <View style={{ width: "100%", aspectRatio: RAID_BANNER_ASPECT_RATIO }}>
          <Skeleton borderRadius={0} height="100%" />
        </View>
        <View style={{ gap: spacing.md, padding: spacing.lg }}>
          <Skeleton height={fontSize.xl} width="66%" />
          <Skeleton height={fontSize.md} width="50%" />
          <Skeleton height={fontSize.md} width="40%" />
        </View>
      </View>
      {CARDS.map((card) => (
        <View key={card} style={[box, { gap: spacing.sm, padding: spacing.md }]}>
          <Skeleton height={fontSize.md} width="40%" />
          {ROWS.map((row) => (
            <Skeleton height={fontSize.md} key={row} />
          ))}
        </View>
      ))}
    </LoadingRegion>
  );
}
