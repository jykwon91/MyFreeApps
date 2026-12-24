import type { WorldPoint } from "@mygamingassistant/api-client/wow/types/worldMap";
import {
  SKETCH_GROUND_RADIUS,
  sketchBox,
  sketchLabelAt,
  sketchLevelRuns,
  sketchLine,
  sketchUnit,
  sketchX,
  sketchY,
} from "@mygamingassistant/api-client/wow/worldMap/routeSketchGeometry";
import { useTheme } from "@platform/mobile";
import { useMemo } from "react";
import { View } from "react-native";
import Svg, { Circle, G, Polyline, Text as SvgText } from "react-native-svg";
import {
  DIRECTIONS_TEST_IDS,
  SKETCH_COLORS,
  SKETCH_END_STROKE_UNITS,
  SKETCH_END_UNITS,
  SKETCH_GROUND_OPACITY,
  SKETCH_HIGHLIGHT_STROKE_UNITS,
  SKETCH_MARK_STROKE_UNITS,
  SKETCH_MARK_TEXT_DROP_UNITS,
  SKETCH_MARK_TEXT_UNITS,
  SKETCH_MARK_UNITS,
  SKETCH_MAX_HEIGHT,
  SKETCH_NORTH_LEFT_UNITS,
  SKETCH_NORTH_TOP_UNITS,
  SKETCH_ROUTE_STROKE_UNITS,
  SKETCH_TEXT_UNITS,
} from "../../../../constants/wowDirections";

/** A numbered line of the directions, marked where it starts. */
interface SketchMark {
  number: number;
  at: WorldPoint;
}

interface RouteSketchSvgProps {
  /** Walkable floor around the route (a faint backdrop). */
  ground: readonly WorldPoint[];
  path: readonly WorldPoint[];
  /** The line being picked out, drawn heavier. */
  highlight: readonly WorldPoint[] | null;
  startLabel: string;
  endLabel: string;
  /** What a screen reader says of the drawing. */
  label: string;
  marks: readonly SketchMark[];
  /** The "N" mark's text, which says which way is up. */
  northLabel: string;
}

/**
 * A sketch of a route where the zone map has no art to draw it on (inside a cave or a building), over the floor around it,
 * north up. The website draws the same plan view in SVG from the same numbers.
 */
export default function RouteSketchSvg({ ground, path, highlight, startLabel, endLabel, label, marks, northLabel }: RouteSketchSvgProps) {
  const { colors, isDark } = useTheme();
  const box = useMemo(() => sketchBox(ground, path), [ground, path]);
  const runs = useMemo(() => sketchLevelRuns(path), [path]);
  if (!path.length) return null;
  const palette = isDark ? SKETCH_COLORS.dark : SKETCH_COLORS.light;
  const start = path[0];
  const end = path[path.length - 1];
  const unit = sketchUnit(box);
  const middle = box.x0 + box.w / 2;
  return (
    <View
      accessible
      accessibilityLabel={label}
      accessibilityRole="image"
      style={{ aspectRatio: box.w / box.h, maxHeight: SKETCH_MAX_HEIGHT, width: "100%", alignSelf: "center", backgroundColor: colors.muted }}
      testID={DIRECTIONS_TEST_IDS.sketch}
    >
      <Svg height="100%" viewBox={`${box.x0} ${box.y0} ${box.w} ${box.h}`} width="100%">
        <G fill={colors.mutedForeground} opacity={SKETCH_GROUND_OPACITY}>
          {ground.map((p, i) => (
            <Circle key={i} cx={sketchX(p)} cy={sketchY(p)} r={SKETCH_GROUND_RADIUS} />
          ))}
        </G>
        {runs.map((run, i) => (
          <Polyline key={i} fill="none" points={sketchLine(run.points)} stroke={palette.bands[run.band]} strokeLinecap="round" strokeLinejoin="round" strokeWidth={unit * SKETCH_ROUTE_STROKE_UNITS} />
        ))}
        {highlight && highlight.length > 1 ? (
          <Polyline fill="none" points={sketchLine(highlight)} stroke={palette.highlight} strokeLinecap="round" strokeLinejoin="round" strokeWidth={unit * SKETCH_HIGHLIGHT_STROKE_UNITS} />
        ) : null}
        {marks.map((mark) => (
          <G key={mark.number}>
            <Circle cx={sketchX(mark.at)} cy={sketchY(mark.at)} fill={SKETCH_COLORS.markFill} r={unit * SKETCH_MARK_UNITS} stroke={SKETCH_COLORS.markStroke} strokeWidth={unit * SKETCH_MARK_STROKE_UNITS} />
            <SvgText fill={SKETCH_COLORS.markText} fontSize={unit * SKETCH_MARK_TEXT_UNITS} fontWeight="700" textAnchor="middle" x={sketchX(mark.at)} y={sketchY(mark.at) + unit * SKETCH_MARK_TEXT_DROP_UNITS}>
              {mark.number}
            </SvgText>
          </G>
        ))}
        <Circle cx={sketchX(start)} cy={sketchY(start)} fill={SKETCH_COLORS.start} r={unit * SKETCH_END_UNITS} stroke={SKETCH_COLORS.markRing} strokeWidth={unit * SKETCH_END_STROKE_UNITS} />
        <Circle cx={sketchX(end)} cy={sketchY(end)} fill={SKETCH_COLORS.end} r={unit * SKETCH_END_UNITS} stroke={SKETCH_COLORS.markRing} strokeWidth={unit * SKETCH_END_STROKE_UNITS} />
        <SvgText fill={colors.foreground} fontSize={unit * SKETCH_TEXT_UNITS} {...sketchLabelAt(start, unit, middle)}>
          {startLabel}
        </SvgText>
        <SvgText fill={colors.foreground} fontSize={unit * SKETCH_TEXT_UNITS} {...sketchLabelAt(end, unit, middle)}>
          {endLabel}
        </SvgText>
        <SvgText fill={colors.mutedForeground} fontSize={unit * SKETCH_TEXT_UNITS} fontWeight="600" x={box.x0 + unit * SKETCH_NORTH_LEFT_UNITS} y={box.y0 + unit * SKETCH_NORTH_TOP_UNITS}>
          {northLabel}
        </SvgText>
      </Svg>
    </View>
  );
}
