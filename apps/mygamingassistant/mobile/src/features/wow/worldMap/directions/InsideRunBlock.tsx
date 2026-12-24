import { DIRECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/directionsCopy";
import { formatYards } from "@mygamingassistant/api-client/wow/worldMap/geometry";
import type { InsideRun } from "@mygamingassistant/api-client/wow/worldMap/insideRuns";
import { insideClimbText, insideSketchText } from "@mygamingassistant/api-client/wow/worldMap/insideSketchText";
import { sketchHasLevels, sketchLevelRuns } from "@mygamingassistant/api-client/wow/worldMap/routeSketchGeometry";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { PRESSED_OPACITY } from "../../../../constants/wowFade";
import { DIRECTIONS_MESSAGES, DIRECTIONS_TEST_IDS } from "../../../../constants/wowDirections";
import RouteSketchSvg from "./RouteSketchSvg";

interface InsideRunBlockProps {
  run: InsideRun;
  /** Where the walk ends: the sketch's end label when the walk ends in here. */
  destination: string;
}

/**
 * The part of a walk inside a cave or building: a sketch of the way through (the zone map only shows the surface) and its
 * numbered lines, numbered as in the walk's full list. Tap a line to pick it out on the sketch.
 */
export default function InsideRunBlock({ run, destination }: InsideRunBlockProps) {
  const { colors, spacing, fontSize, radius } = useTheme();
  const [highlight, setHighlight] = useState<number | null>(null);
  const { title, startLabel, endLabel, first, label } = insideSketchText(run, destination);
  const hasLevels = useMemo(() => sketchHasLevels(sketchLevelRuns(run.path)), [run.path]);
  const marks = useMemo(() => run.steps.map((step, i) => ({ number: first + i, at: step.points[0] })), [run.steps, first]);
  return (
    <View style={{ gap: spacing.sm }}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
        {`${title} · ${formatYards(run.yards)}${insideClimbText(run.climb)}`}
      </Text>
      <RouteSketchSvg
        endLabel={endLabel}
        ground={run.ground}
        highlight={highlight === null ? null : run.steps[highlight].points}
        label={label}
        marks={marks}
        northLabel={DIRECTIONS_COPY.sketchNorthMark}
        path={run.path}
        startLabel={startLabel}
      />
      <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>
        {`${DIRECTIONS_COPY.sketchNorthUp}${hasLevels ? DIRECTIONS_COPY.sketchLighterHigher : ""}${DIRECTIONS_COPY.sketchCaption}`}
      </Text>
      {run.steps.map((step, i) => (
        <Pressable
          key={`${i}-${step.text}`}
          accessibilityLabel={DIRECTIONS_MESSAGES.insideLineLabel(first + i, step.text)}
          accessibilityRole="button"
          accessibilityState={{ selected: highlight === i }}
          onPress={() => setHighlight(highlight === i ? null : i)}
          style={({ pressed }) => ({
            minHeight: MIN_TOUCH_TARGET,
            justifyContent: "center",
            paddingHorizontal: spacing.sm,
            borderRadius: radius.sm,
            backgroundColor: highlight === i ? colors.muted : "transparent",
            opacity: pressed ? PRESSED_OPACITY : 1,
          })}
          testID={DIRECTIONS_TEST_IDS.insideLine}
        >
          <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{DIRECTIONS_MESSAGES.insideLineLabel(first + i, step.text)}</Text>
        </Pressable>
      ))}
    </View>
  );
}
