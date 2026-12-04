import { Link } from "react-router-dom";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { RACES_TEXT } from "@mygamingassistant/api-client/wow/data/races/racesConfig";
import { worldMapZoneHref } from "@mygamingassistant/api-client/wow/lib/dungeons/dungeonHref";
import { raceStartZoneTag } from "@mygamingassistant/api-client/wow/lib/races/raceStartZoneTag";
import type { RaceStartZone } from "@mygamingassistant/api-client/wow/types/races/raceStartZone";
import { RACES_COPY } from "@mygamingassistant/api-client/wow/data/races/racesCopy";

/** "Starts in Elwynn Forest" + its badge (Classic data, or Unconfirmed for a race Classic doesn't have) + a World Map link. */
export default function RaceStartZoneLine({ zone }: { zone: RaceStartZone }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm" data-testid="race-start-zone">
      <span>
        {RACES_COPY.startsIn} <span className="font-medium">{zone.name}</span>
      </span>
      <ProvenanceBadge {...raceStartZoneTag(zone)} />
      {zone.uiMapId !== null ? (
        <Link
          to={worldMapZoneHref(zone.uiMapId)}
          className="inline-flex min-h-[44px] items-center text-sm underline underline-offset-2 sm:min-h-0"
        >
          {RACES_TEXT.showOnMap}
        </Link>
      ) : null}
    </p>
  );
}
