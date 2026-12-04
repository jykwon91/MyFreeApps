import { RACES_COPY } from "@mygamingassistant/api-client/wow/data/races/racesCopy";
import { RACES_TEXT } from "@mygamingassistant/api-client/wow/data/races/racesConfig";
import { worldMapZoneHref } from "@mygamingassistant/api-client/wow/lib/dungeons/dungeonHref";
import { raceStartZoneTag } from "@mygamingassistant/api-client/wow/lib/races/raceStartZoneTag";
import type { RaceStartZone } from "@mygamingassistant/api-client/wow/types/races/raceStartZone";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";

/** "Starts in Elwynn Forest" with its source tag, and a map link once the app has the map. */
export default function RaceStartZoneLine({ zone }: { zone: RaceStartZone }) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>
        {RACES_COPY.startsIn} <Text style={{ fontWeight: "600" }}>{zone.name}</Text>
      </Text>
      <ProvenanceBadge {...raceStartZoneTag(zone)} />
      {zone.uiMapId !== null ? (
        <WowLink href={worldMapZoneHref(zone.uiMapId)}>{(open) => <TextLink label={RACES_TEXT.showOnMap} onPress={open} />}</WowLink>
      ) : null}
    </View>
  );
}
