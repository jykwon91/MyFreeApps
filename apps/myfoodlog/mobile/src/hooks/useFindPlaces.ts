import { useFindNearbyPlacesMutation } from "@myfoodlog/api-client/store/placesApi";
import * as Location from "expo-location";
import { useState } from "react";
import { LOCATION_COPY } from "../constants/location";
import type { CoarsePosition } from "../types/CoarsePosition";
import type { FindPlacesState } from "../types/FindPlacesState";
import { confirmLocationUse } from "../utils/confirmLocationUse";
import { lookupFailureMessage, lookupFailureOf } from "../utils/lookupFailureOf";
import { roundCoordinate } from "../utils/roundCoordinate";

const IDLE: FindPlacesState = { status: "idle" };

/**
 * "Find places near me". The phone's position is asked for only when the owner taps, with the app's own explanation first
 * (When-In-Use only, once). It goes to our own API for that one request, which rounds it before asking OpenStreetMap.
 * The phone keeps only a copy rounded to about 110 m, in memory, for a place typed in this visit: never logged, never stored.
 */
export function useFindPlaces(): { state: FindPlacesState; position: CoarsePosition | null; find: () => Promise<void> } {
  const [findNearby, lookup] = useFindNearbyPlacesMutation();
  const [state, setState] = useState<FindPlacesState>(IDLE);
  const [position, setPosition] = useState<CoarsePosition | null>(null);

  async function hasPermission(): Promise<boolean> {
    const current = await Location.getForegroundPermissionsAsync();
    if (current.granted) return true;
    if (!current.canAskAgain) {
      setState({ status: "failed", message: LOCATION_COPY.denied });
      return false;
    }
    if (!(await confirmLocationUse())) {
      setState(IDLE);
      return false;
    }
    const asked = await Location.requestForegroundPermissionsAsync();
    if (!asked.granted) setState({ status: "failed", message: LOCATION_COPY.denied });
    return asked.granted;
  }

  async function currentFix(): Promise<Location.LocationObject | null> {
    try {
      return await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    } catch {
      setState({ status: "failed", message: LOCATION_COPY.unavailable });
      return null;
    }
  }

  async function find(): Promise<void> {
    setState({ status: "busy" });
    if (!(await hasPermission())) return;
    const fix = await currentFix();
    if (fix === null) return;
    setPosition({ lat: roundCoordinate(fix.coords.latitude), lng: roundCoordinate(fix.coords.longitude) });
    try {
      const found = await findNearby({ lat: fix.coords.latitude, lng: fix.coords.longitude }).unwrap();
      setState({ status: "done", items: found.items, attribution: found.attribution });
    } catch (error) {
      setState({ status: "failed", message: lookupFailureMessage(lookupFailureOf(error)) });
    } finally {
      // Nothing keeps the coordinates the request was made with.
      lookup.reset();
    }
  }

  return { state, position, find };
}
