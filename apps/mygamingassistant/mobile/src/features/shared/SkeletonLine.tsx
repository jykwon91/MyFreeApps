import { Skeleton } from "@platform/mobile";
import { Text, View, type DimensionValue, type TextStyle } from "react-native";

interface SkeletonLineProps {
  /** The size (and line height, where it sets one) of the text the bar stands in for. */
  textStyle: Pick<TextStyle, "fontSize" | "lineHeight">;
  width?: DimensionValue;
  testID?: string;
}

/**
 * A bar exactly as tall as a line of text at the phone's text size. An unseen line of that text sets the height:
 * Android grows large sizes by less than small ones, so multiplying by the font scale would overshoot.
 */
export default function SkeletonLine({ textStyle, width = "100%", testID }: SkeletonLineProps) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width }}>
      <Text style={[textStyle, { opacity: 0 }]} testID={testID ? `${testID}-size` : undefined}>
        {"\u00A0"}
      </Text>
      <Skeleton height="100%" style={{ position: "absolute" }} testID={testID} />
    </View>
  );
}
