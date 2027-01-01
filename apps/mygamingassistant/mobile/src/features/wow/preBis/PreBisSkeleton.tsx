import type { PreBisSection } from "@mygamingassistant/api-client/wow/types/preBis/preBisSection";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { preBisSlotCount } from "@mygamingassistant/api-client/wow/lib/preBis/preBisSlotCount";
import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { PRE_BIS_MESSAGES, PRE_BIS_SKELETON_CARDS, PRE_BIS_TEST_IDS } from "../../../constants/wowPreBis";
import PreBisCardSkeleton from "./PreBisCardSkeleton";
import PreBisSlotSkeleton from "./PreBisSlotSkeleton";

/** The plan while it loads: the summary, the part picker and the chosen part's outline (a card per slot, or a few cards for the others), each drawn as tall as the loaded one. */
export default function PreBisSkeleton({ classId, section }: { classId: WowClassId; section: PreBisSection }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const cardCount = section === "slots" ? preBisSlotCount(classId) : PRE_BIS_SKELETON_CARDS[section];
  const box = { gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card } as const;
  return (
    <LoadingRegion label={PRE_BIS_MESSAGES.loading} style={{ gap: spacing.lg }} testID={PRE_BIS_TEST_IDS.skeleton}>
      <View style={box}>
        <Skeleton height={fontSize.md} width="90%" />
        <Skeleton height={fontSize.sm} width="70%" />
      </View>
      <View style={box} testID={PRE_BIS_TEST_IDS.summarySkeleton}>
        <Skeleton height={fontSize.md} width="45%" />
        <Skeleton height={fontSize.md} width="65%" />
      </View>
      <Skeleton height={MIN_TOUCH_TARGET + 2 * spacing.xs} testID={PRE_BIS_TEST_IDS.sectionsSkeleton} width="100%" />
      <View style={{ gap: spacing.md }}>
        <Skeleton height={fontSize.lg} width="50%" />
        {Array.from({ length: cardCount }, (_, index) => (section === "slots" ? <PreBisSlotSkeleton key={index} /> : <PreBisCardSkeleton key={index} />))}
      </View>
    </LoadingRegion>
  );
}
