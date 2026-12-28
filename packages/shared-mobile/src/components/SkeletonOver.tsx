import { StyleSheet, View } from "react-native";
import type { SkeletonOverProps } from "../types/SkeletonOverProps";
import Skeleton from "./Skeleton";

/**
 * A loading bar as big as invisible content that is laid out in its place. The phone's own line heights, text scale and
 * wrapping decide the size, so the bar can't drift from the control it is replaced by.
 */
export default function SkeletonOver({ children, testID }: SkeletonOverProps) {
  return (
    <View>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        style={{ opacity: 0 }}
        testID={testID === undefined ? undefined : `${testID}-sizer`}
      >
        {children}
      </View>
      <Skeleton
        height="100%"
        style={StyleSheet.absoluteFill}
        testID={testID}
        width="100%"
      />
    </View>
  );
}
