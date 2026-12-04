import { OUTAGE_COPY } from "@mygamingassistant/api-client/wow/data/serverStatus/serverStatusCopy";
import { formatDuration } from "@mygamingassistant/api-client/wow/lib/serverStatus/formatDuration";
import type { Outage } from "@mygamingassistant/api-client/wow/types/serverStatus/outage";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { formatOutageSpan } from "../../../utils/formatOutageSpan";

interface OutageRowProps {
  outage: Outage;
  now: number;
}

/** One recorded outage: the ruleset, when, and how long. One still going is marked in the danger colour. */
export default function OutageRow({ outage, now }: OutageRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const isOngoing = outage.end === null;
  const duration = outage.end === null ? OUTAGE_COPY.ongoing(formatDuration(now - outage.start)) : formatDuration(outage.end - outage.start);
  return (
    <View accessible style={{ gap: spacing.xs, paddingVertical: spacing.sm, borderTopWidth: 1, borderColor: colors.border }}>
      <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{outage.name}</Text>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{formatOutageSpan(outage)}</Text>
      <Text style={{ fontSize: fontSize.sm, fontWeight: isOngoing ? "600" : "400", color: isOngoing ? colors.destructiveText : colors.foreground }}>
        {duration}
      </Text>
    </View>
  );
}
