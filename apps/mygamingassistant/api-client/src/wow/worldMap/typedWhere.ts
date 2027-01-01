import type { WorldMapData } from "../types/worldMap";
import { parseCoords } from "./parseCoords";
import { findPlaces, type Place } from "./places";
import { correctPlaceName } from "./search";
import { splitPlaceAndCoords } from "./where";

/** What "Where are you?" suggests for what's typed so far. */
export interface TypedWhere {
  /** Places the name could be. */
  suggestions: Place[];
  /** The spot typed after the name ("Old Town 78.4, 53.2"), if any. */
  position: { x: number; y: number } | null;
  /** A misspelt place ("tristfal"): the right spelling, whose places `suggestions` are. */
  didYouMean: string | null;
  /** What was typed with the spelling fixed, for Set to read. */
  fixedText: string;
}

const NONE: TypedWhere = { suggestions: [], position: null, didYouMean: null, fixedText: "" };

/** Places for a typed name — and, like a web search, the right spelling of a misspelt one. Coordinates alone suggest nothing. */
export function typedWhere(text: string, data: WorldMapData, places: readonly Place[]): TypedWhere {
  if (parseCoords(text)) return NONE;
  const split = splitPlaceAndCoords(text);
  if (!split) return NONE;
  const suggestions = findPlaces(split.name, places);
  const fix = suggestions.length || !split.name ? null : correctPlaceName(split.name, data, places);
  if (!fix) return { ...NONE, suggestions, position: split.position };
  const fixedText = text.trim().replace(split.name, fix.didYouMean);
  return { suggestions: fix.places, position: split.position, didYouMean: fix.didYouMean, fixedText };
}
