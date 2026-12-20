import type { GatheringZone } from "@mygamingassistant/api-client/wow/types/gathering/gatheringZone";
import type { ResolvedNode } from "@mygamingassistant/api-client/wow/types/gathering/resolvedNode";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GATHERING_MESSAGES, GATHERING_TEST_IDS } from "../../../constants/wowGathering";
import GatheringItemName from "./GatheringItemName";
import GatheringZoneRow from "./GatheringZoneRow";

interface GatheringBandCardProps {
  /** "70–115". */
  skillRange: string;
  nodes: readonly ResolvedNode[];
  zones: readonly GatheringZone[];
  tip: string;
  isCurrent: boolean;
}

/** One stretch of the route: what to gather and the skill each needs, the tip, and the zones with the most of it. */
export default function GatheringBandCard({ skillRange, nodes, zones, tip, isCurrent }: GatheringBandCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View
      accessibilityState={{ selected: isCurrent }}
      style={{ gap: spacing.sm, padding: spacing.md, borderWidth: isCurrent ? 2 : 1, borderRadius: radius.md, borderColor: isCurrent ? colors.primary : colors.border, backgroundColor: colors.card }}
      testID={GATHERING_TEST_IDS.band}
    >
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
        <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "700", color: colors.foreground }}>
          {GATHERING_MESSAGES.bandTitle(skillRange)}
        </Text>
        {isCurrent ? <Text style={{ fontSize: fontSize.sm, fontWeight: "700", color: colors.primary }}>{GATHERING_MESSAGES.youAreHere}</Text> : null}
      </View>
      {nodes.map((n) => (
        <GatheringItemName itemId={n.node.itemId} key={n.node.node} name={n.node.name}>
          <Text style={muted}>{GATHERING_MESSAGES.atSkill(n.thresholds.orange)}</Text>
        </GatheringItemName>
      ))}
      {tip ? <Text style={muted}>{tip}</Text> : null}
      {zones.length === 0 ? (
        <Text style={muted}>{GATHERING_MESSAGES.noZones}</Text>
      ) : (
        zones.map((zone) => <GatheringZoneRow key={zone.zoneId} zone={zone} />)
      )}
    </View>
  );
}
