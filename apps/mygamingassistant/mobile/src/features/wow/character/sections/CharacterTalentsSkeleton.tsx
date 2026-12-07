import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { CHARACTER_ITEM_ICON_SIZE, CHARACTER_MESSAGES, CHARACTER_SKELETON_TALENT_ROWS } from "../../../../constants/wowCharacter";
import SkeletonLine from "../../../shared/SkeletonLine";

/** The talents' shape while the class's trees load: the point split, the tree switch, the hint, bordered two-line talent rows, then the footnote. */
export default function CharacterTalentsSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <LoadingRegion label={CHARACTER_MESSAGES.loadingTalents} style={{ gap: spacing.lg }}>
      <View style={{ gap: spacing.md }}>
        <SkeletonLine textStyle={{ fontSize: fontSize.sm }} width="80%" />
        <Skeleton height={MIN_TOUCH_TARGET + spacing.sm} />
        <View style={{ gap: spacing.sm }}>
          <SkeletonLine textStyle={{ fontSize: fontSize.xs }} width="70%" />
          {Array.from({ length: CHARACTER_SKELETON_TALENT_ROWS }, (_, index) => (
            <View
              key={index}
              style={{
                minHeight: MIN_TOUCH_TARGET,
                flexDirection: "row",
                alignItems: "center",
                gap: spacing.md,
                padding: spacing.sm,
                borderWidth: 1,
                borderRadius: radius.md,
                borderColor: colors.border,
              }}
            >
              <Skeleton height={CHARACTER_ITEM_ICON_SIZE} width={CHARACTER_ITEM_ICON_SIZE} />
              <View style={{ flex: 1 }}>
                <SkeletonLine textStyle={{ fontSize: fontSize.md }} width="60%" />
                <SkeletonLine textStyle={{ fontSize: fontSize.sm }} width="30%" />
              </View>
            </View>
          ))}
        </View>
      </View>
      <SkeletonLine textStyle={{ fontSize: fontSize.xs }} width="90%" />
    </LoadingRegion>
  );
}
