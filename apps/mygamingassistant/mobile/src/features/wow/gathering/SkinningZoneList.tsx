import { CLASSIC_ROUTE_TAG } from "@mygamingassistant/api-client/wow/data/provenance/provenanceTags";
import type { SkinningZone } from "@mygamingassistant/api-client/wow/types/gathering/skinningZone";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GATHERING_MESSAGES } from "../../../constants/wowGathering";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import SkinningZoneRow from "./SkinningZoneRow";

/** The few zones to skin in now: mob levels and spawns are Classic data, so the list says so. */
export default function SkinningZoneList({ zones }: { zones: readonly SkinningZone[] }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  if (zones.length === 0) return <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{GATHERING_MESSAGES.noSkinZones}</Text>;
  return (
    <View style={{ gap: spacing.xs }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
        <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
          {GATHERING_MESSAGES.whereToGo}
        </Text>
        <ProvenanceBadge {...CLASSIC_ROUTE_TAG} />
      </View>
      <View style={{ borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}>
        {zones.map((zone, index) => (
          <View key={zone.zoneId} style={{ borderTopWidth: index === 0 ? 0 : 1, borderColor: colors.border }}>
            <SkinningZoneRow zone={zone} />
          </View>
        ))}
      </View>
    </View>
  );
}
