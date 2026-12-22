import { FACTION_NAME } from "@mygamingassistant/api-client/wow/data/factionNames";
import { FOREVER_DUNGEON_COPY } from "@mygamingassistant/api-client/wow/data/dungeons/dungeonPageConfig";
import { doorLabel } from "@mygamingassistant/api-client/wow/lib/dungeons/describeDungeon";
import { worldMapZoneHref } from "@mygamingassistant/api-client/wow/lib/dungeons/dungeonHref";
import type { Dungeon } from "@mygamingassistant/api-client/wow/types/dungeons/dungeon";
import type { DungeonEntranceZone } from "@mygamingassistant/api-client/wow/types/dungeons/dungeonEntranceZone";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { formatYards } from "@mygamingassistant/api-client/wow/worldMap/geometry";
import { formatMapCoords } from "@mygamingassistant/api-client/wow/worldMap/routeDistance";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { DUNGEON_TEST_IDS, DUNGEONS_MESSAGES } from "../../../constants/wowDungeons";
import MapLink from "../shared/MapLink";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import SectionCard from "../shared/SectionCard";

function EntranceZone({ zone }: { zone: DungeonEntranceZone }) {
  const { colors, spacing, fontSize } = useTheme();
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View style={{ gap: spacing.xs }} testID={DUNGEON_TEST_IDS.zone}>
      <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
        {zone.zoneName}
        {zone.subzone ? <Text style={{ fontWeight: "400", color: colors.mutedForeground }}>{` · ${zone.subzone}`}</Text> : null}
      </Text>
      {zone.doors.length === 0 ? <Text style={muted}>{DUNGEONS_MESSAGES.areaOnly}</Text> : null}
      {zone.doors.map((door) => (
        <Text key={door.trigger} style={{ fontSize: fontSize.md, color: colors.foreground }} testID={DUNGEON_TEST_IDS.door}>
          {doorLabel(door)}
          <Text style={{ color: colors.mutedForeground }}>{` · ${formatMapCoords(door.x, door.y)}`}</Text>
        </Text>
      ))}
      <MapLink
        accessibilityLabel={zone.doors.length > 0 ? FOREVER_DUNGEON_COPY.entranceLink : FOREVER_DUNGEON_COPY.areaLink(zone.zoneName)}
        href={worldMapZoneHref(zone.zoneId)}
        label={zone.doors.length > 0 ? FOREVER_DUNGEON_COPY.entranceLink : FOREVER_DUNGEON_COPY.areaLink(zone.zoneName)}
      />
      {zone.flightPaths.length > 0 ? (
        <View style={{ gap: spacing.xs }} testID={DUNGEON_TEST_IDS.flight}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm }}>
            <Text style={muted}>{DUNGEONS_MESSAGES.flightHeading}</Text>
            <ProvenanceBadge provenance={PROVENANCE.client} />
          </View>
          {zone.flightPaths.map((flight) => (
            <Text key={flight.faction} style={{ fontSize: fontSize.md, color: colors.foreground }}>
              <Text style={{ color: colors.mutedForeground }}>{`${FACTION_NAME[flight.faction]}: `}</Text>
              {`${flight.name} `}
              <Text style={{ color: colors.mutedForeground }}>{`(${formatYards(flight.yards)})`}</Text>
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/**
 * "Where is it?": per zone, the area, the nearest flight path for each faction, then each door with its coordinates. A new Forever
 * dungeon has no doors: only the area the game puts it in, or nothing. Each zone links to its World Map; directions are still on the website.
 */
export default function DungeonWhere({ dungeon }: { dungeon: Dungeon }) {
  const { colors, spacing, fontSize } = useTheme();
  const tag = dungeon.entrances.length > 0 ? { provenance: dungeon.newInForever ? PROVENANCE.client : PROVENANCE.classic } : undefined;
  return (
    <View testID={DUNGEON_TEST_IDS.where}>
      <SectionCard tag={tag} title={DUNGEONS_MESSAGES.where}>
        {dungeon.entrances.length === 0 ? <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{DUNGEONS_MESSAGES.noPlace}</Text> : null}
        <View style={{ gap: spacing.lg }}>
          {dungeon.entrances.map((zone) => (
            <EntranceZone key={zone.zoneId} zone={zone} />
          ))}
        </View>
      </SectionCard>
    </View>
  );
}
