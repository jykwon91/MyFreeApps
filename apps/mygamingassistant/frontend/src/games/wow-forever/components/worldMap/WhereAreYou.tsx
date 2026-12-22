import { MapPin } from "lucide-react";
import SearchCombobox from "@/games/wow-forever/components/worldMap/SearchCombobox";
import WhereSummary from "@/games/wow-forever/components/worldMap/WhereSummary";
import type { WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import { placeLabel, type Place } from "@mygamingassistant/api-client/wow/worldMap/places";
import { useWhereEntry } from "@mygamingassistant/api-client/wow/hooks/useWhereEntry";

interface WhereAreYouProps {
  data: WorldMapData;
  places: readonly Place[];
  zoneId: number | null;
  position: { x: number; y: number } | null;
  onSet: (zoneId: number, position: { x: number; y: number } | null) => void;
}

const SPELLING_ID = "did-you-mean";

/**
 * "Where are you?": a place name ("Goldshire", "Stormwind"), what the
 * minimap shows ("Old Town 78.4, 53.2"), bare coordinates or a /way command.
 * The line under it always says where the page thinks you are.
 */
export default function WhereAreYou({ data, places, zoneId, position, onSet }: WhereAreYouProps) {
  const entry = useWhereEntry({ data, places, zoneId, position, onSet });
  const { text, typed, error, choice, current } = entry;

  function pick(id: string) {
    if (id === SPELLING_ID) {
      entry.takeSpelling();
      return;
    }
    const place = places.find((p) => p.id === id);
    if (place) entry.choosePlace(place, typed.position);
  }

  return (
    <div className="space-y-2">
      <SearchCombobox
        id="wm-where"
        label="Where are you?"
        placeholder='"Goldshire", "Old Town 78.4, 53.2" or "42.1, 65.9"'
        value={text}
        onValueChange={entry.setText}
        groups={[
          {
            label: "Spelling",
            options: typed.didYouMean
              ? [{ id: SPELLING_ID, keepOpen: true, primary: `Did you mean ${typed.didYouMean}?`, secondary: `Nothing matches — showing places for "${typed.didYouMean}"` }]
              : [],
          },
          {
            label: "Places",
            options: typed.suggestions.map((place) => ({ id: place.id, primary: placeLabel(place) })),
          },
        ]}
        onPick={pick}
        onSubmit={entry.submit}
        invalid={error !== null}
        describedBy={error ? "wm-where-error" : undefined}
        icon={<MapPin className="h-4 w-4" aria-hidden />}
        action={
          <button type="button" onClick={entry.submit} className="rounded-md border px-3 text-sm min-h-[44px] hover:bg-muted/40">
            Set
          </button>
        }
      />
      {error && (
        <p id="wm-where-error" role="alert" className="text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      {choice && (
        <div role="group" aria-label="Which place?" className="space-y-1">
          <p className="text-sm">Which one?</p>
          <div className="flex flex-wrap gap-2">
            {choice.options.map((place) => (
              <button
                key={place.id}
                type="button"
                onClick={() => entry.choosePlace(place, choice.position)}
                className="rounded-md border px-3 text-sm min-h-[44px] hover:bg-muted/40"
              >
                {placeLabel(place)}
              </button>
            ))}
          </div>
        </div>
      )}
      <WhereSummary
        data={data}
        places={places}
        zoneId={zoneId}
        position={position}
        approximate={current?.approximate ?? false}
        onCurrentZone={current?.onCurrentZone ?? false}
        onMoveMap={(mapId) => {
          if (position) entry.apply({ zoneId: mapId, position, approximate: false, onCurrentZone: false });
        }}
      />
    </div>
  );
}
