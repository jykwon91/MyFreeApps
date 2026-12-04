import { useId, useMemo, useState, type ReactNode } from "react";
import SearchCombobox, { type ComboGroup } from "@/games/wow-forever/components/worldMap/SearchCombobox";
import type { WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import { areaLabel } from "@mygamingassistant/api-client/wow/worldMap/describeRank";
import { defaultResultCount, type MapSearch } from "@mygamingassistant/api-client/wow/worldMap/mapSearch";
import { placeLabel, PLACE_KIND, type Place } from "@mygamingassistant/api-client/wow/worldMap/places";
import { searchMap, type SearchContext } from "@mygamingassistant/api-client/wow/worldMap/search";
import { normalizeText } from "@mygamingassistant/api-client/wow/worldMap/searchText";
import { ENDPOINT_KIND, type TripStart } from "@mygamingassistant/api-client/wow/worldMap/trip";
import { resolveWhere, WHERE_RESULT } from "@mygamingassistant/api-client/wow/worldMap/where";

/** A choice above the search results ("Your location", "Choose on map"). */
export interface FieldShortcut {
  id: string;
  primary: string;
  secondary?: string;
}

interface EndpointFieldProps {
  id: string;
  label: ReactNode;
  placeholder: string;
  /** What the box shows until the player types over it (the chosen end's name). */
  initialText: string;
  data: WorldMapData;
  places: readonly Place[];
  context: SearchContext;
  /** The zone bare coordinates are read on. */
  currentZoneId: number | null;
  onChoose: (end: TripStart) => void;
  shortcuts?: readonly FieldShortcut[];
  onShortcut?: (id: string) => void;
  /** "Show all on the map": every NPC the words match ("warlock trainer"). Without it the box only picks one. */
  onShowAll?: (search: MapSearch) => void;
  icon?: ReactNode;
}

const NPC_PREFIX = "npc:";
const PLACE_PREFIX = "place:";
const SHORTCUT_PREFIX = "shortcut:";
const SHOW_ALL_ID = "show-all";
const SPELLING_ID = "did-you-mean";
const HAS_DIGIT = /\d/;

const PLACE_HINT: Readonly<Record<Place["kind"], string>> = {
  [PLACE_KIND.city]: "City",
  [PLACE_KIND.zone]: "Zone",
  [PLACE_KIND.district]: "District",
  [PLACE_KIND.town]: "Town",
  [PLACE_KIND.building]: "Building",
  [PLACE_KIND.area]: "Area",
};

/**
 * One end of a trip, typed like a maps app: an NPC ("Ryback", "cooking
 * trainer stormwind"), a place ("Goldshire", "SW") or coordinates
 * ("Goldshire 42.1, 65.9", "/way Elwynn Forest 42 65"). Remount it (key) to
 * show a new chosen end.
 */
export default function EndpointField(props: EndpointFieldProps) {
  const { data, places, context, onChoose, shortcuts = [], onShortcut, onShowAll } = props;
  const [text, setText] = useState(props.initialText);
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();
  const edited = text !== props.initialText;
  const results = useMemo(
    () => (edited ? searchMap(text, data, places, context) : { npcs: [], allNpcs: [], places: [] }),
    [edited, text, data, places, context],
  );

  // Two or more matches ("warlock trainer", "flight master"): offer them all as markers.
  const canShowAll = onShowAll !== undefined && results.allNpcs.length > 1;
  const showAllCount = defaultResultCount(results.allNpcs, context.faction);
  // A misspelling ("tristfal glades"): the results are for the fixed spelling, and saying so comes first.
  const searched = results.didYouMean ?? text.trim();
  const spelling: ComboGroup = {
    label: "Spelling",
    options: results.didYouMean
      ? [{ id: SPELLING_ID, keepOpen: true, primary: `Did you mean ${results.didYouMean}?`, secondary: `Nothing matches "${text.trim()}" — showing results for "${results.didYouMean}"` }]
      : [],
  };
  const groups: ComboGroup[] = [
    spelling,
    { label: "Quick picks", options: shortcuts.map((s) => ({ ...s, id: `${SHORTCUT_PREFIX}${s.id}` })) },
    {
      label: "On the map",
      options: canShowAll
        ? [{ id: SHOW_ALL_ID, primary: `Show all ${showAllCount} on the map`, secondary: `Every "${searched}" match, listed and marked on the map` }]
        : [],
    },
    {
      label: "NPCs",
      options: results.npcs.map(({ poi, zone, boss }) => ({
        id: `${NPC_PREFIX}${poi.id}`,
        primary: boss ? `${boss} — boss in ${poi.name}` : [poi.name, poi.title].filter(Boolean).join(" — "),
        secondary: areaLabel(poi, zone),
      })),
    },
    {
      label: "Places",
      options: results.places.map((place) => ({
        id: `${PLACE_PREFIX}${place.id}`,
        primary: placeLabel(place),
        secondary: PLACE_HINT[place.kind],
      })),
    },
  ];

  function choose(end: TripStart) {
    setError(null);
    onChoose(end);
  }

  function showAll() {
    setError(null);
    onShowAll?.({ query: searched, hits: results.allNpcs });
  }

  function pick(optionId: string) {
    if (optionId === SPELLING_ID && results.didYouMean) {
      setText(results.didYouMean);
      return;
    }
    if (optionId === SHOW_ALL_ID) {
      showAll();
      return;
    }
    if (optionId.startsWith(SHORTCUT_PREFIX)) {
      setText(props.initialText);
      onShortcut?.(optionId.slice(SHORTCUT_PREFIX.length));
      return;
    }
    if (optionId.startsWith(NPC_PREFIX)) choose({ kind: ENDPOINT_KIND.npc, poiId: optionId.slice(NPC_PREFIX.length) });
    if (optionId.startsWith(PLACE_PREFIX)) choose({ kind: ENDPOINT_KIND.place, placeId: optionId.slice(PLACE_PREFIX.length) });
  }

  /** Enter with nothing highlighted: coordinates are read, a name takes the best match. */
  function submit() {
    if (!edited) return;
    const typed = text.trim();
    if (HAS_DIGIT.test(typed)) {
      const where = resolveWhere(typed, data, places, props.currentZoneId);
      if (where.kind === WHERE_RESULT.error) {
        setError(where.message);
        return;
      }
      if (where.kind === WHERE_RESULT.set) {
        const spot = where.position ?? { x: 50, y: 50 };
        choose({ kind: ENDPOINT_KIND.point, zoneId: where.zoneId, x: spot.x, y: spot.y });
        return;
      }
      const [first] = where.options;
      if (where.position) choose({ kind: ENDPOINT_KIND.point, zoneId: first.zoneId, ...where.position });
      else choose({ kind: ENDPOINT_KIND.place, placeId: first.id });
      return;
    }
    // A place typed by its name ("Goldshire") beats the NPCs who live there.
    const key = normalizeText(searched);
    const named = results.places.find((place) => [place.name, ...place.aliases].some((n) => normalizeText(n) === key));
    if (named) {
      choose({ kind: ENDPOINT_KIND.place, placeId: named.id });
      return;
    }
    // Words that describe a kind of NPC rather than name one ("warlock trainer"): all of them.
    if (canShowAll && !results.allNpcs[0].byName) {
      showAll();
      return;
    }
    const first = groups.slice(3).flatMap((g) => g.options)[0];
    if (first) pick(first.id);
    else setError(`I don't know "${typed}". Try a town, an NPC name, or coordinates like 42.1, 65.9.`);
  }

  return (
    <div className="space-y-1">
      <SearchCombobox
        id={props.id}
        label={props.label}
        placeholder={props.placeholder}
        value={text}
        onValueChange={(value) => {
          setText(value);
          setError(null);
        }}
        groups={groups}
        onPick={pick}
        onSubmit={submit}
        selectOnFocus
        emptyText={edited ? "No NPCs or places match. Check the spelling, try fewer words, or type coordinates." : undefined}
        describedBy={error ? errorId : undefined}
        invalid={error !== null}
        icon={props.icon}
      />
      {error && (
        <p id={errorId} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
