import { DIRECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/directionsCopy";
import type { TravelSettingsState } from "@mygamingassistant/api-client/wow/hooks/useTravelSettings";
import type { PlayerFaction, WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import { FLIGHT_MODE, type FlightMode } from "@mygamingassistant/api-client/wow/worldMap/directions";
import { flightPlaceName, groupFlightNodes } from "@mygamingassistant/api-client/wow/worldMap/flightPathGroups";
import { usableFlightNodes } from "@mygamingassistant/api-client/wow/worldMap/flightRoutes";
import { LoadingButton, SegmentedControl, useTheme } from "@platform/mobile";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { DIRECTIONS_TEST_IDS } from "../../../../constants/wowDirections";
import CheckRow from "../../checklists/CheckRow";
import Disclosure from "../../shared/Disclosure";

interface FlightPathChoiceProps {
  data: WorldMapData;
  faction: PlayerFaction;
  travel: TravelSettingsState;
}

const FLIGHT_SEGMENTS: readonly { value: FlightMode; label: string }[] = DIRECTIONS_COPY.flightOptions.map((option) => ({ value: option.id, label: option.label }));

/** All / only the flight paths you've found / none: new characters have to discover each one on foot. */
export default function FlightPathChoice({ data, faction, travel }: FlightPathChoiceProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { settings, setFlights, setKnown } = travel;
  const nodes = useMemo(() => usableFlightNodes(data.flightNodes, faction), [data, faction]);
  const groups = useMemo(() => groupFlightNodes(nodes, data), [nodes, data]);
  const known = new Set(settings.knownFlightIds);
  const knownCount = nodes.filter((node) => known.has(node.id)).length;
  // Open the list the first time there's nothing ticked yet; after that it's the player's.
  const [startOpen] = useState(knownCount === 0);
  return (
    <View style={{ gap: spacing.sm }} testID={DIRECTIONS_TEST_IDS.flights}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
        {DIRECTIONS_COPY.flightPaths}
      </Text>
      <SegmentedControl accessibilityLabel={DIRECTIONS_COPY.flightPaths} onChange={setFlights} segments={FLIGHT_SEGMENTS} value={settings.flights} />
      {settings.flights === FLIGHT_MODE.none ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{DIRECTIONS_COPY.flightsNone}</Text> : null}
      {settings.flights === FLIGHT_MODE.known ? (
        <>
          {knownCount === 0 ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{DIRECTIONS_COPY.flightsNoneTicked}</Text> : null}
          <Disclosure defaultOpen={startOpen} label={DIRECTIONS_COPY.flightsTicked(knownCount, nodes.length)}>
            <View style={{ gap: spacing.md }} testID={DIRECTIONS_TEST_IDS.flightList}>
              {groups.map((group) => (
                <View key={group.continent} style={{ gap: spacing.xs }}>
                  <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
                    {group.name}
                  </Text>
                  <View style={{ flexDirection: "row", gap: spacing.sm }}>
                    <View style={{ flex: 1 }}>
                      <LoadingButton accessibilityLabel={DIRECTIONS_COPY.tickAllOn(group.name)} onPress={() => setKnown(group.ids, true)} variant="secondary">
                        {DIRECTIONS_COPY.tickAll}
                      </LoadingButton>
                    </View>
                    <View style={{ flex: 1 }}>
                      <LoadingButton accessibilityLabel={DIRECTIONS_COPY.untickAllOn(group.name)} onPress={() => setKnown(group.ids, false)} variant="secondary">
                        {DIRECTIONS_COPY.untickAll}
                      </LoadingButton>
                    </View>
                  </View>
                  {group.zones.map((zone) => (
                    <View key={zone.zoneName}>
                      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{zone.zoneName}</Text>
                      {zone.nodes.map((node) => (
                        <CheckRow
                          key={node.id}
                          accessibilityLabel={node.name}
                          isChecked={known.has(node.id)}
                          label={flightPlaceName(node)}
                          onToggle={() => setKnown([node.id], !known.has(node.id))}
                        />
                      ))}
                    </View>
                  ))}
                </View>
              ))}
            </View>
          </Disclosure>
        </>
      ) : null}
    </View>
  );
}
