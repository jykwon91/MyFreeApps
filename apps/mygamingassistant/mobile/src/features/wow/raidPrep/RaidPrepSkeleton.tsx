import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { RAID_PREP_MESSAGES, RAID_PREP_STAGE_COUNT, RAID_PREP_TEST_IDS } from "../../../constants/wowRaidPrep";

/** The screen while the raid list loads: the notice and summary cards, then each stage shut with its title and its line under it. */
export default function RaidPrepSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const box = { gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card } as const;
  return (
    <LoadingRegion label={RAID_PREP_MESSAGES.loading} style={{ gap: spacing.lg }} testID={RAID_PREP_TEST_IDS.skeleton}>
      <View style={box}>
        <Skeleton height={fontSize.md} width="90%" />
        <Skeleton height={fontSize.sm} width="70%" />
      </View>
      <View style={box}>
        <Skeleton height={fontSize.md} width="85%" />
        <Skeleton height={fontSize.md} width="30%" />
      </View>
      {Array.from({ length: RAID_PREP_STAGE_COUNT }, (_, index) => (
        <View key={index} style={box}>
          <Skeleton height={fontSize.lg} width="45%" />
          <Skeleton height={fontSize.sm} width="30%" />
        </View>
      ))}
    </LoadingRegion>
  );
}
