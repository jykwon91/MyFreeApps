import { Thumbnail, useTheme } from "@platform/mobile";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { AIM_ZOOM_SCALE, LINEUP_DETAIL_MESSAGES, LINEUP_PANE_ASPECT_RATIO, PANE_LABEL_BACKGROUND, PANE_LABEL_COLOR } from "../../constants/lineupDetail";
import type { LineupPaneSpec } from "../../types/LineupPaneSpec";
import LineupClip from "./LineupClip";

interface LineupPaneProps {
  pane: LineupPaneSpec;
  /** The lineup's title, for a screen reader to describe the picture. */
  title: string;
}

/** One beat of a lineup (stand, aim, throw or landing): its looping clip over its still, or a short note when it has neither. */
export default function LineupPane({ pane, title }: LineupPaneProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  // A clip that can't load leaves the still under it showing; a new clip address gets a fresh try.
  const [failedClip, setFailedClip] = useState<string | null>(null);
  const showClip = pane.clipUrl !== null && pane.clipUrl !== failedClip;
  const kind = pane.clipUrl ? LINEUP_DETAIL_MESSAGES.clipSuffix : "";
  return (
    <View
      accessibilityLabel={`${title}, ${pane.label.toLowerCase()} ${kind}`.trim()}
      accessibilityRole="image"
      accessible
      style={{ aspectRatio: LINEUP_PANE_ASPECT_RATIO, overflow: "hidden", borderRadius: radius.md, backgroundColor: colors.muted }}
      testID={`lineup-pane-${pane.key}`}
    >
      <View style={[StyleSheet.absoluteFill, pane.isZoomed ? { transform: [{ scale: AIM_ZOOM_SCALE }] } : null]}>
        {pane.imageUrl ? <Thumbnail failedMessage={LINEUP_DETAIL_MESSAGES.pictureFailed} source={{ uri: pane.imageUrl }} style={StyleSheet.absoluteFill} /> : null}
        {showClip && pane.clipUrl ? <LineupClip onFail={() => setFailedClip(pane.clipUrl)} url={pane.clipUrl} /> : null}
      </View>
      {pane.note ? (
        <View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center", gap: spacing.xs, padding: spacing.md }]}>
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground, textAlign: "center" }}>{pane.note.title}</Text>
          {pane.note.caption ? <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground, textAlign: "center" }}>{pane.note.caption}</Text> : null}
        </View>
      ) : null}
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ position: "absolute", top: spacing.sm, left: spacing.sm, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.sm, backgroundColor: PANE_LABEL_BACKGROUND }}
      >
        <Text style={{ fontSize: fontSize.xs, fontWeight: "600", letterSpacing: 1, color: PANE_LABEL_COLOR }}>{pane.label}</Text>
      </View>
    </View>
  );
}
