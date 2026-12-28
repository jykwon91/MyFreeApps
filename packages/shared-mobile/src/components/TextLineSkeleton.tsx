import { StyleSheet, Text, View } from "react-native";
import type { TextLineSkeletonProps } from "../types/TextLineSkeletonProps";
import Skeleton from "./Skeleton";

/** A non-breaking space: a line of text with nothing in it, which still takes a full line. */
const BLANK_LINE = " ";

/**
 * A loading bar exactly as tall as the text it stands in for. The height isn't computed from the font size: an
 * invisible `Text` of that size (and, for a paragraph, those words) is laid out across the row, so the phone's own
 * line height, text scale and wrapping decide, and the bar can't drift from the line it is replaced by.
 */
export default function TextLineSkeleton({ fontSize, fontWeight, text, width = "100%", testID }: TextLineSkeletonProps) {
  return (
    <View>
      <Text
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ fontSize, fontWeight, opacity: 0 }}
        testID={testID === undefined ? undefined : `${testID}-sizer`}
      >
        {text ?? BLANK_LINE}
      </Text>
      <Skeleton height="100%" style={StyleSheet.absoluteFill} testID={testID} width={width} />
    </View>
  );
}
