import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { WritTurnInSummary } from "@mygamingassistant/api-client/wow/types/writs/writTurnInSummary";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { WRITS_MESSAGES, WRITS_TEST_IDS } from "../../../constants/wowWrits";
import ProvenanceBadge from "../shared/ProvenanceBadge";

/** Where the writ is handed in: the zone, the coordinates, and that a player saw it there (with the day). Only drawn for a writ with a recorded spot. */
export default function WritTurnIn({ turnIn }: { turnIn: WritTurnInSummary }) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs }} testID={WRITS_TEST_IDS.turnIn}>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>
        <Text style={{ color: colors.mutedForeground }}>{WRITS_MESSAGES.turnIn}: </Text>
        <Text style={{ fontWeight: "600" }}>{turnIn.zone}</Text> · {turnIn.coords}
      </Text>
      <ProvenanceBadge date={turnIn.seenOn} provenance={PROVENANCE.seen} />
    </View>
  );
}
