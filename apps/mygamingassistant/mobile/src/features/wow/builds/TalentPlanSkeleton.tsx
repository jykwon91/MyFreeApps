import { TALENT_PLAN_SKELETON_LINES } from "@mygamingassistant/api-client/wow/data/builds/buildsConfig";
import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { BUILDS_MESSAGES, BUILDS_TEST_IDS } from "../../../constants/wowBuilds";

/** The talent card while the class's trees load. */
export default function TalentPlanSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <LoadingRegion label={BUILDS_MESSAGES.loadingTalents} testID={BUILDS_TEST_IDS.talentSkeleton}>
      <View style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}>
        <Skeleton height={fontSize.md} width="70%" />
        <Skeleton height={fontSize.sm} width="55%" />
        {Array.from({ length: TALENT_PLAN_SKELETON_LINES }, (_, line) => (
          <Skeleton height={fontSize.md} key={line} width="80%" />
        ))}
        <Skeleton height={MIN_TOUCH_TARGET} width="60%" />
        <Skeleton height={MIN_TOUCH_TARGET} width="60%" />
      </View>
    </LoadingRegion>
  );
}
