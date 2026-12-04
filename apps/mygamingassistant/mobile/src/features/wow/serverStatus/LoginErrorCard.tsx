import { LOGIN_HELP_COPY } from "@mygamingassistant/api-client/wow/data/serverStatus/serverStatusCopy";
import type { LoginErrorEntry } from "@mygamingassistant/api-client/wow/types/serverStatus/loginErrorEntry";
import { useTheme } from "@platform/mobile";
import { Platform, Text, View } from "react-native";
import { MONOSPACE_FONT } from "../../../constants/fonts";
import ProvenanceBadge from "../shared/ProvenanceBadge";

/** One login problem: the code and message, what it means and what to try. */
export default function LoginErrorCard({ entry }: { entry: LoginErrorEntry }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const body = { fontSize: fontSize.sm, color: colors.foreground };
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border }}>
      <View accessible accessibilityRole="header">
        {entry.code ? (
          <Text style={{ fontFamily: Platform.select(MONOSPACE_FONT), fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
            {entry.code}
          </Text>
        ) : null}
        <Text style={{ fontSize: fontSize.md, fontWeight: entry.code ? "400" : "600", color: colors.foreground }}>{entry.title}</Text>
      </View>
      <ProvenanceBadge {...entry.provenance} />
      <Text style={body}>{entry.meaning}</Text>
      <Text style={[body, { fontWeight: "600" }]}>{LOGIN_HELP_COPY.stepsHeading}</Text>
      {entry.steps.map((step, index) => (
        <View key={step} style={{ flexDirection: "row", gap: spacing.sm }}>
          <Text style={body}>{`${index + 1}.`}</Text>
          <Text style={[body, { flex: 1 }]}>{step}</Text>
        </View>
      ))}
    </View>
  );
}
