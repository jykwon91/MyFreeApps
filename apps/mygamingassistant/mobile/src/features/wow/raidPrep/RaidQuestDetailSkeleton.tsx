import { Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";

/** Bars where a quest's giver, goals and turn-in will be. Hidden from screen readers: the attunement's one loading region says it is loading. */
export default function RaidQuestDetailSkeleton() {
  const { spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <Skeleton height={fontSize.md} width="80%" />
      <Skeleton height={fontSize.md} width="60%" />
    </View>
  );
}
