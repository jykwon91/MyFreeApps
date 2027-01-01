import { BUILDS_COPY } from "@mygamingassistant/api-client/wow/data/builds/buildsCopy";
import type { Playstyle } from "@mygamingassistant/api-client/wow/types/builds/playstyle";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { BUILDS_TEST_IDS } from "../../../constants/wowBuilds";

/** What the picked playstyle does, what it costs, and which stats it looks for. */
export default function PlaystyleSummary({ playstyle }: { playstyle: Playstyle }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={BUILDS_TEST_IDS.summary}>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{playstyle.summary}</Text>
      <Text style={muted}>{BUILDS_COPY.giveUp(playstyle.tradeoff)}</Text>
      <Text style={muted}>{BUILDS_COPY.looksFor(playstyle.priority)}</Text>
    </View>
  );
}
