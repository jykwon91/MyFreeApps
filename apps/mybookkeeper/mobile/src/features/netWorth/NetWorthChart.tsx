import type { NetWorthChartRow } from "@mybookkeeper/api-client/types/net-worth/net-worth-chart-row";
import { axisMoney } from "@mybookkeeper/api-client/utils/axisMoney";
import { useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import Svg, { G, Line, Path } from "react-native-svg";
import { NET_WORTH_AREA_OPACITY, NET_WORTH_AXIS_GAPS, NET_WORTH_AXIS_LABEL_PAD, NET_WORTH_AXIS_LABEL_SLACK, NET_WORTH_AXIS_MAX_FONT_SCALE, NET_WORTH_CHART_HEIGHT, NET_WORTH_LINE_STROKE } from "../../constants/netWorth";
import NetWorthAxisLabel from "./NetWorthAxisLabel";
import { netWorthAxisDays } from "./netWorthAxisDays";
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
  const plotHeight = NET_WORTH_CHART_HEIGHT + 2 * NET_WORTH_AXIS_LABEL_PAD;
  // Side labels are positioned on their gridlines, so they add no width of their own: these unseen copies of every one give the column the width of the widest as drawn, not as counted in characters.
  const days = netWorthAxisDays(rows);
  const gridY = (tick: number) => NET_WORTH_CHART_HEIGHT - ((tick - axis.low) / (axis.high - axis.low)) * NET_WORTH_CHART_HEIGHT;

  return (
    <View accessibilityLabel={accessibilityLabel} accessibilityRole="image" accessible style={{ gap: spacing.xs }} testID="net-worth-chart">
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <View importantForAccessibility="no-hide-descendants" style={{ height: plotHeight }}>
          {axis.ticks.map((tick) => (
            <Text key={tick} maxFontSizeMultiplier={NET_WORTH_AXIS_MAX_FONT_SCALE} style={[labelStyle, { height: 0, opacity: 0, paddingLeft: NET_WORTH_AXIS_LABEL_SLACK }]} testID="net-worth-axis-sizer">{axisMoney(tick)}</Text>
          ))}
          {axis.ticks.map((tick) => (
            <NetWorthAxisLabel centerY={NET_WORTH_AXIS_LABEL_PAD + gridY(tick)} key={tick}>{axisMoney(tick)}</NetWorthAxisLabel>
          ))}
        </View>
        <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ flex: 1, height: plotHeight }}>
          {width > 0 ? (
            <Svg height={plotHeight} width={width}>
              <G y={NET_WORTH_AXIS_LABEL_PAD}>
                {axis.ticks.map((tick) => (
                  <Line key={tick} stroke={colors.border} strokeWidth={1} x1={0} x2={width} y1={gridY(tick)} y2={gridY(tick)} />
                ))}
                <Path d={areaPath(points, NET_WORTH_CHART_HEIGHT)} fill={colors.primary} fillOpacity={NET_WORTH_AREA_OPACITY} />
                <Path d={linePath(points)} fill="none" stroke={colors.primary} strokeLinejoin="round" strokeWidth={NET_WORTH_LINE_STROKE} />
              </G>
            </Svg>
          ) : null}
        </View>
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={labelStyle}>{days.first}</Text>
        <Text style={labelStyle}>{days.last}</Text>
      </View>
    </View>
  );
}
