import { countOffline } from "@mygamingassistant/api-client/wow/lib/serverStatus/countOffline";
import { serverSummary } from "@mygamingassistant/api-client/wow/lib/serverStatus/serverSummary";
import type { ServerRuleset } from "@mygamingassistant/api-client/wow/types/serverStatus/serverRuleset";
import { useAnnouncement, useTheme, useToneColor } from "@platform/mobile";
import { Text, View } from "react-native";

/** "All servers online", "2 of 4 servers offline" or "All servers offline", toned to match. Read out when it changes. */
export default function SummaryLine({ rulesets }: { rulesets: readonly ServerRuleset[] }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const { tone, text } = serverSummary(countOffline(rulesets), rulesets.length);
  const toned = useToneColor(tone);
  useAnnouncement(text, "polite", { onChangeOnly: true });
  return (
    <View style={{ padding: spacing.md, borderRadius: radius.md, backgroundColor: toned?.background ?? colors.muted }}>
      <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: toned?.foreground ?? colors.foreground }}>{text}</Text>
    </View>
  );
}
