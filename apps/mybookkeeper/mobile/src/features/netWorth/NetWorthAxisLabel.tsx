import { useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text } from "react-native";
import { NET_WORTH_AXIS_MAX_FONT_SCALE } from "../../constants/netWorth";

interface NetWorthAxisLabelProps {
  children: string;
  /** Where the label's gridline is, from the top of the label column. */
  centerY: number;
}

/** A side label centred on its gridline, whatever size the text is: it measures itself rather than guessing a line height. */
export default function NetWorthAxisLabel({ children, centerY }: NetWorthAxisLabelProps) {
  const { colors, fontSize } = useTheme();
  const [height, setHeight] = useState(0);
  return (
    <Text
      maxFontSizeMultiplier={NET_WORTH_AXIS_MAX_FONT_SCALE}
      numberOfLines={1}
      onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
      style={{ position: "absolute", left: 0, right: 0, textAlign: "right", top: centerY - height / 2, fontSize: fontSize.xs, color: colors.mutedForeground }}
    >
      {children}
    </Text>
  );
}
