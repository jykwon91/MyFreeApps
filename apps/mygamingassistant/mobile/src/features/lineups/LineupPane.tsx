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
  /** Whether this pane is on screen, and the screen is the one showing: only then does its clip play. */
  isVisible: boolean;
}

/** One beat of a lineup (stand, aim, throw or landing): its looping clip over its still, or its note when it has neither. */
export default function LineupPane({ pane, title, isVisible }: LineupPaneProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  // A clip that can't load leaves the still under it showing; a new clip address gets a fresh try.
  const [failedClip, setFailedClip] = useState<string | null>(null);
  const showClip = pane.clipUrl !== null && pane.clipUrl !== failedClip;
  const note = showClip || pane.imageUrl ? null : pane.note;
  const label = pane.label.toLowerCase();
  const description = note
    ? `${label}: ${note.title}${note.caption ? ` ${note.caption}` : ""}`
    : `${title}, ${label}${showClip ? ` ${LINEUP_DETAIL_MESSAGES.clipSuffix}` : ""}`;
  return (
    <View
      accessibilityLabel={description}
      accessibilityRole={note ? "text" : "image"}
      accessible
      style={{ aspectRatio: LINEUP_PANE_ASPECT_RATIO, overflow: "hidden", borderRadius: radius.md, backgroundColor: colors.muted }}
      testID={`lineup-pane-${pane.key}`}
    >
      <View style={[StyleSheet.absoluteFill, pane.isZoomed ? { transform: [{ scale: AIM_ZOOM_SCALE }] } : null]}>
        {pane.imageUrl ? <Thumbnail failedMessage={LINEUP_DETAIL_MESSAGES.pictureFailed} source={{ uri: pane.imageUrl }} style={StyleSheet.absoluteFill} /> : null}
        {showClip && pane.clipUrl ? <LineupClip isPlaying={isVisible} onFail={() => setFailedClip(pane.clipUrl)} url={pane.clipUrl} /> : null}
      </View>
      {note ? (
        <View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center", gap: spacing.xs, padding: spacing.md }]}>
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground, textAlign: "center" }}>{note.title}</Text>
          {note.caption ? <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground, textAlign: "center" }}>{note.caption}</Text> : null}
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
