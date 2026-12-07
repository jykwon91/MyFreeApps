import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { CHARACTER_ITEM_ICON_SIZE, CHARACTER_MESSAGES, CHARACTER_SKELETON_TALENT_ROWS } from "../../../../constants/wowCharacter";
import SkeletonLine from "../../../shared/SkeletonLine";

/** The talents' shape while the class's trees load: the point split, the tree switch, then talent rows. */
export default function CharacterTalentsSkeleton() {
  const { spacing, fontSize } = useTheme();
  return (
    <LoadingRegion label={CHARACTER_MESSAGES.loadingTalents} style={{ gap: spacing.md }}>
      <SkeletonLine textStyle={{ fontSize: fontSize.sm }} width="80%" />
      <Skeleton height={MIN_TOUCH_TARGET + spacing.sm} />
      {Array.from({ length: CHARACTER_SKELETON_TALENT_ROWS }, (_, index) => (
        <View key={index} style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          <Skeleton height={CHARACTER_ITEM_ICON_SIZE} width={CHARACTER_ITEM_ICON_SIZE} />
          <View style={{ flex: 1 }}>
            <SkeletonLine textStyle={{ fontSize: fontSize.md }} width="60%" />
          </View>
        </View>
      ))}
    </LoadingRegion>
  );
}
