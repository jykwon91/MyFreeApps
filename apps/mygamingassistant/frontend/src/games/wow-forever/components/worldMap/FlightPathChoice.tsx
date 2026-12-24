import { useMemo, useState } from "react";
import SegmentedToggle from "@/games/wow-forever/components/shared/SegmentedToggle";
import type { TravelSettingsState } from "@mygamingassistant/api-client/wow/hooks/useTravelSettings";
import { DIRECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/directionsCopy";
import type { PlayerFaction, WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import { FLIGHT_MODE } from "@mygamingassistant/api-client/wow/worldMap/directions";
import { usableFlightNodes } from "@mygamingassistant/api-client/wow/worldMap/flightRoutes";
import { flightPlaceName, groupFlightNodes } from "@mygamingassistant/api-client/wow/worldMap/flightPathGroups";

interface FlightPathChoiceProps {
  data: WorldMapData;
  faction: PlayerFaction;
  travel: TravelSettingsState;
}

/** All / only the flight paths you've found / none — new characters have to discover each one on foot. */
export default function FlightPathChoice({ data, faction, travel }: FlightPathChoiceProps) {
  const { settings, setFlights, setKnown } = travel;
  const nodes = useMemo(() => usableFlightNodes(data.flightNodes, faction), [data, faction]);
  const groups = useMemo(() => groupFlightNodes(nodes, data), [nodes, data]);
  const known = new Set(settings.knownFlightIds);
  const knownCount = nodes.filter((n) => known.has(n.id)).length;
  // Open the list the first time there's nothing ticked yet; after that it's the player's.
  const [startOpen] = useState(knownCount === 0);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-sm font-medium">{DIRECTIONS_COPY.flightPaths}</span>
        <SegmentedToggle label={DIRECTIONS_COPY.flightPaths} options={DIRECTIONS_COPY.flightOptions} value={settings.flights} onChange={setFlights} className="flex-wrap" />
      </div>
      {settings.flights === FLIGHT_MODE.none && (
        <p className="text-sm text-muted-foreground">{DIRECTIONS_COPY.flightsNone}</p>
      )}
      {settings.flights === FLIGHT_MODE.known && (
        <>
          {knownCount === 0 && (
            <p className="text-sm text-muted-foreground">{DIRECTIONS_COPY.flightsNoneTicked}</p>
          )}
          <details open={startOpen} className="rounded-md border">
            <summary className="flex min-h-[44px] cursor-pointer items-center px-3 text-sm sm:min-h-[36px]">
              {DIRECTIONS_COPY.flightsTicked(knownCount, nodes.length)}
            </summary>
            <div className="max-h-80 space-y-4 overflow-y-auto border-t p-3">
              {groups.map((group) => (
                <fieldset key={group.continent} className="space-y-2">
                  <legend className="flex w-full flex-wrap items-center gap-2 text-sm font-medium">
                    {group.name}
                    <button
                      type="button"
                      onClick={() => setKnown(group.ids, true)}
                      aria-label={DIRECTIONS_COPY.tickAllOn(group.name)}
                      className="rounded-md border px-2 text-xs font-normal min-h-[44px] sm:min-h-[28px] hover:bg-muted/40"
                    >
                      {DIRECTIONS_COPY.tickAll}
                    </button>
                    <button
                      type="button"
                      onClick={() => setKnown(group.ids, false)}
                      aria-label={DIRECTIONS_COPY.untickAllOn(group.name)}
                      className="rounded-md border px-2 text-xs font-normal min-h-[44px] sm:min-h-[28px] hover:bg-muted/40"
                    >
                      {DIRECTIONS_COPY.untickAll}
                    </button>
                  </legend>
                  {group.zones.map((zone) => (
                    <div key={zone.zoneName}>
                      <p className="text-xs text-muted-foreground">{zone.zoneName}</p>
                      <ul className="grid sm:grid-cols-2">
                        {zone.nodes.map((node) => (
                          <li key={node.id}>
                            <label className="flex min-h-[44px] items-center gap-2 text-sm sm:min-h-[32px]">
                              <input
                                type="checkbox"
                                checked={known.has(node.id)}
                                onChange={(e) => setKnown([node.id], e.target.checked)}
                                aria-label={node.name}
                                className="h-4 w-4"
                              />
                              {flightPlaceName(node)}
                            </label>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </fieldset>
              ))}
            </div>
          </details>
        </>
      )}
    </div>
  );
}
