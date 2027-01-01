import type { WorldMapData } from "../types/worldMap";
import type { Place } from "./places";
import type { MapSearchResults } from "./search";
import { normalizeText } from "./searchText";
import { ENDPOINT_KIND, type Endpoint } from "./trip";
import { resolveWhere, WHERE_RESULT } from "./where";

const HAS_DIGIT = /\d/;

export const ENDPOINT_SUBMIT = { choose: "choose", showAll: "showAll", error: "error" } as const;

/** What pressing Enter in a From / To box with nothing picked from the list comes to. */
export type EndpointSubmit =
  | { kind: typeof ENDPOINT_SUBMIT.choose; end: Endpoint }
  | { kind: typeof ENDPOINT_SUBMIT.showAll }
  | { kind: typeof ENDPOINT_SUBMIT.error; message: string };

interface EndpointSubmitInput {
  /** What's typed. */
  text: string;
  /** What the search was run for: the typed words, or their corrected spelling. */
  searched: string;
  data: WorldMapData;
  places: readonly Place[];
  /** The zone bare coordinates are read on. */
  currentZoneId: number | null;
  results: MapSearchResults;
  /** The box can offer every NPC the words match ("Show all on the map"). */
  canShowAll: boolean;
}

export function unknownEndpointMessage(typed: string): string {
  return `I don't know "${typed}". Try a town, an NPC name, or coordinates like 42.1, 65.9.`;
}

/**
 * Enter in a From / To box: coordinates are read, a place named exactly beats the NPCs who live there, words that describe
 * a kind of NPC ("warlock trainer") show them all (where the box can), and a name takes its best match.
 */
export function submitEndpointText(input: EndpointSubmitInput): EndpointSubmit {
  const { text, searched, data, places, currentZoneId, results, canShowAll } = input;
  const typed = text.trim();
  if (HAS_DIGIT.test(typed)) {
    const where = resolveWhere(typed, data, places, currentZoneId);
    if (where.kind === WHERE_RESULT.error) return { kind: ENDPOINT_SUBMIT.error, message: where.message };
    if (where.kind === WHERE_RESULT.set) {
      const spot = where.position ?? { x: 50, y: 50 };
      return { kind: ENDPOINT_SUBMIT.choose, end: { kind: ENDPOINT_KIND.point, zoneId: where.zoneId, x: spot.x, y: spot.y } };
    }
    const [first] = where.options;
    if (where.position) return { kind: ENDPOINT_SUBMIT.choose, end: { kind: ENDPOINT_KIND.point, zoneId: first.zoneId, ...where.position } };
    return { kind: ENDPOINT_SUBMIT.choose, end: { kind: ENDPOINT_KIND.place, placeId: first.id } };
  }
  const key = normalizeText(searched);
  const named = results.places.find((place) => [place.name, ...place.aliases].some((name) => normalizeText(name) === key));
  if (named) return { kind: ENDPOINT_SUBMIT.choose, end: { kind: ENDPOINT_KIND.place, placeId: named.id } };
  if (canShowAll && !results.allNpcs[0].byName) return { kind: ENDPOINT_SUBMIT.showAll };
  const [npc] = results.npcs;
  if (npc) return { kind: ENDPOINT_SUBMIT.choose, end: { kind: ENDPOINT_KIND.npc, poiId: npc.poi.id } };
  const [place] = results.places;
  if (place) return { kind: ENDPOINT_SUBMIT.choose, end: { kind: ENDPOINT_KIND.place, placeId: place.id } };
  return { kind: ENDPOINT_SUBMIT.error, message: unknownEndpointMessage(typed) };
}
