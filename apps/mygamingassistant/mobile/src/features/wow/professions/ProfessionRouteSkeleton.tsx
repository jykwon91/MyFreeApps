import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { PROFESSIONS_MESSAGES, PROFESSIONS_SKELETON_ROWS, PROFESSIONS_TEST_IDS, PROFESSION_ICON_SIZE } from "../../../constants/wowProfessions";
import SectionCard from "../shared/SectionCard";

/** Stands in for the route: its section, the skill field, the cost lines, then route cards (range and recipe, make count, materials, learn). */
export default function ProfessionRouteSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <SectionCard title={PROFESSIONS_MESSAGES.route}>
      <LoadingRegion label={PROFESSIONS_MESSAGES.loadingRoute} style={{ gap: spacing.md }} testID={PROFESSIONS_TEST_IDS.skeleton}>
        <Skeleton height={fontSize.md} width="80%" />
        <Skeleton height={MIN_TOUCH_TARGET} />
        <Skeleton height={fontSize.sm} width="60%" />
        {Array.from({ length: PROFESSIONS_SKELETON_ROWS }, (_, index) => (
          <View key={index} style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <Skeleton height={fontSize.md} width={56} />
              <Skeleton height={PROFESSION_ICON_SIZE} width={PROFESSION_ICON_SIZE} />
              <Skeleton height={fontSize.md} width="45%" />
            </View>
            <Skeleton height={fontSize.sm} width="55%" />
            <Skeleton height={fontSize.sm} width="30%" />
            <Skeleton height={PROFESSION_ICON_SIZE} width="70%" />
            <Skeleton height={fontSize.sm} width="65%" />
          </View>
        ))}
      </LoadingRegion>
    </SectionCard>
  );
}
