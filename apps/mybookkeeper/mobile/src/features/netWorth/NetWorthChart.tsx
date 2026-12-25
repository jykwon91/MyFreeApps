import type { NetWorthChartRow } from "@mybookkeeper/api-client/types/net-worth/net-worth-chart-row";
import { axisMoney } from "@mybookkeeper/api-client/utils/axisMoney";
import { useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import Svg, { Line, Path } from "react-native-svg";
import { NET_WORTH_AREA_OPACITY, NET_WORTH_AXIS_GAPS, NET_WORTH_AXIS_MAX_FONT_SCALE, NET_WORTH_CHART_HEIGHT, NET_WORTH_LINE_STROKE } from "../../constants/netWorth";
import { areaPath, chartPoints, linePath, valueAxis } from "./netWorthChartScale";

interface NetWorthChartProps {
  rows: readonly NetWorthChartRow[];
  /** What a screen reader says in place of the drawing: the range and where the line starts and ends. */
  accessibilityLabel: string;
}

/** Net worth per day as one filled line, drawn in the theme's colours. The values are also listed under it, so the drawing is one image to a screen reader. */
export default function NetWorthChart({ rows, accessibilityLabel }: NetWorthChartProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [width, setWidth] = useState(0);
  const axis = valueAxis(rows.map((row) => row.net), NET_WORTH_AXIS_GAPS);
  const points = chartPoints(rows.map((row) => row.net), axis, width, NET_WORTH_CHART_HEIGHT);
  const labelStyle = { fontSize: fontSize.xs, color: colors.mutedForeground };
  const gridY = (tick: number) => NET_WORTH_CHART_HEIGHT - ((tick - axis.low) / (axis.high - axis.low)) * NET_WORTH_CHART_HEIGHT;

  return (
    <View accessibilityLabel={accessibilityLabel} accessibilityRole="image" accessible style={{ gap: spacing.xs }} testID="net-worth-chart">
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <View importantForAccessibility="no-hide-descendants" style={{ height: NET_WORTH_CHART_HEIGHT, justifyContent: "space-between" }}>
          {[...axis.ticks].reverse().map((tick) => (
            <Text key={tick} maxFontSizeMultiplier={NET_WORTH_AXIS_MAX_FONT_SCALE} style={labelStyle}>{axisMoney(tick)}</Text>
          ))}
        </View>
        <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ flex: 1, height: NET_WORTH_CHART_HEIGHT }}>
          {width > 0 ? (
            <Svg height={NET_WORTH_CHART_HEIGHT} width={width}>
              {axis.ticks.map((tick) => (
                <Line key={tick} stroke={colors.border} strokeWidth={1} x1={0} x2={width} y1={gridY(tick)} y2={gridY(tick)} />
              ))}
              <Path d={areaPath(points, NET_WORTH_CHART_HEIGHT)} fill={colors.primary} fillOpacity={NET_WORTH_AREA_OPACITY} />
              <Path d={linePath(points)} fill="none" stroke={colors.primary} strokeLinejoin="round" strokeWidth={NET_WORTH_LINE_STROKE} />
            </Svg>
          ) : null}
        </View>
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={labelStyle}>{rows[0]?.label}</Text>
        <Text style={labelStyle}>{rows[rows.length - 1]?.label}</Text>
      </View>
    </View>
  );
}
