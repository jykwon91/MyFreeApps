import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { RAID_PREP_MESSAGES, RAID_PREP_TEST_IDS } from "../../../constants/wowRaidPrep";

const SLOT_CARDS = 3;

/** The resistance gear's shape while it loads: the lead line and a few slot cards (slot, item, fire resistance, tick, How to get it). */
export default function RaidResistSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <LoadingRegion label={RAID_PREP_MESSAGES.loadingResist} style={{ gap: spacing.sm }} testID={RAID_PREP_TEST_IDS.resistSkeleton}>
      <Skeleton height={fontSize.sm} width="85%" />
      {Array.from({ length: SLOT_CARDS }, (_, index) => (
        <View key={index} style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}>
          <Skeleton height={fontSize.sm} width="25%" />
          <Skeleton height={fontSize.md} width="70%" />
          <Skeleton height={fontSize.md} width="30%" />
          <Skeleton height={fontSize.md} width="45%" />
        </View>
      ))}
    </LoadingRegion>
  );
}
