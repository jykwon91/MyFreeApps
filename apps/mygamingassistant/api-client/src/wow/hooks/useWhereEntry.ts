import { useMemo, useState } from "react";
import type { WorldMapData } from "../types/worldMap";
import type { Place } from "../worldMap/places";
import { typedWhere, type TypedWhere } from "../worldMap/typedWhere";
import { WHERE_RESULT, placeSpot, resolveWhere, type WhereSpot } from "../worldMap/where";

/** Places a typed name could be, waiting for "Which one?". */
export interface WhereChoice {
  options: readonly Place[];
  position: { x: number; y: number } | null;
}

export interface WhereEntryState {
  text: string;
  /** Typing clears the error. */
  setText: (text: string) => void;
  typed: TypedWhere;
  error: string | null;
  choice: WhereChoice | null;
  /** Reads what's typed: sets the spot, asks which place, or says what's wrong. */
  submit: () => void;
  /** A suggested or offered place, at the spot typed after its name if any. */
  choosePlace: (place: Place, at: { x: number; y: number } | null) => void;
  /** Takes the right spelling of a misspelt place into the field. */
  takeSpelling: () => void;
  /** Saves a spot as it is. */
  apply: (spot: WhereSpot) => void;
  /** How the saved spot was last set here, while it is still the saved one. */
  current: WhereSpot | null;
}

interface WhereEntryInput {
  data: WorldMapData;
  places: readonly Place[];
  zoneId: number | null;
  position: { x: number; y: number } | null;
  /** `spot` says how it was read (a town's centre, or coordinates). */
  onSet: (zoneId: number, position: { x: number; y: number } | null, spot: WhereSpot) => void;
}

/**
 * "Where are you?" as typed: a place name ("Goldshire"), what the minimap shows ("Old Town 78.4, 53.2"), bare
 * coordinates or a /way command. A misspelt place offers its right spelling, like a web search.
 */
export function useWhereEntry({ data, places, zoneId, position, onSet }: WhereEntryInput): WhereEntryState {
  const [text, setRawText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [choice, setChoice] = useState<WhereChoice | null>(null);
  const [lastSet, setLastSet] = useState<WhereSpot | null>(null);
  const typed = useMemo(() => typedWhere(text, data, places), [text, data, places]);

  function setText(value: string) {
    setRawText(value);
    setError(null);
  }

  function apply(spot: WhereSpot) {
    setRawText("");
    setError(null);
    setChoice(null);
    setLastSet(spot);
    onSet(spot.zoneId, spot.position, spot);
  }

  function choosePlace(place: Place, at: { x: number; y: number } | null) {
    if (at) apply({ zoneId: place.zoneId, position: at, approximate: false, onCurrentZone: false });
    else apply(placeSpot(place));
  }

  function submit() {
    // Its places are for the fixed spelling, so Set means that spelling.
    const result = resolveWhere(typed.didYouMean ? typed.fixedText : text, data, places, zoneId);
    if (result.kind === WHERE_RESULT.error) {
      setError(result.message);
      setChoice(null);
      return;
    }
    if (result.kind === WHERE_RESULT.choose) {
      setError(null);
      setChoice({ options: result.options, position: result.position });
      return;
    }
    apply(result);
  }

  // What was last typed here only describes the spot while it's still the one saved.
  const current = lastSet?.zoneId === zoneId && lastSet.position === position ? lastSet : null;
  return { text, setText, typed, error, choice, submit, choosePlace, takeSpelling: () => setRawText(typed.fixedText), apply, current };
}
