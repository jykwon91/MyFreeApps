import { placeLabel } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { zoneLevelNote } from "@mygamingassistant/api-client/wow/gathering/zoneLevelNote";
import type { GatheringZone } from "@mygamingassistant/api-client/wow/types/gathering/gatheringZone";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GATHERING_MESSAGES, GATHERING_SMALL_ICON_SIZE, GATHERING_TEST_IDS } from "../../../constants/wowGathering";
import DirectionsLink from "../shared/DirectionsLink";
import GatheringItemName from "./GatheringItemName";

/** One zone to gather in: what is worth it there (the locked ones marked), its spawns, levels and the busiest spot, with Directions there. */
export default function GatheringZoneRow({ zone }: { zone: GatheringZone }) {
  const { colors, spacing, fontSize } = useTheme();
  const note = zoneLevelNote(zone);
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View style={{ gap: spacing.xs, padding: spacing.md }} testID={GATHERING_TEST_IDS.zone}>
      <View accessible style={{ gap: spacing.xs }}>
        <Text style={{ fontSize: fontSize.md, fontWeight: "700", color: colors.foreground }}>{zone.zoneName}</Text>
        {zone.nodes.map((node) => (
          <GatheringItemName itemId={node.id} key={node.name} name={node.name} size={GATHERING_SMALL_ICON_SIZE}>
            <Text style={muted}>{node.needs === null ? `(${node.requires})` : `(${GATHERING_MESSAGES.needs(node.needs)})`}</Text>
          </GatheringItemName>
        ))}
        <Text style={muted}>{GATHERING_MESSAGES.spawnLine(zone.count, zone.skill, placeLabel(zone.spot))}</Text>
        {zone.pickableCount < zone.totalCount ? <Text style={muted}>{GATHERING_MESSAGES.tooHard(zone.totalCount - zone.pickableCount, zone.totalCount, zone.skill)}</Text> : null}
        {note ? <Text style={muted}>{note}</Text> : null}
      </View>
      <DirectionsLink name={zone.zoneName} spot={zone.spot} />
    </View>
  );
}
